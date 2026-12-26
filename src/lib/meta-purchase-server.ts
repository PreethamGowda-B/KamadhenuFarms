import { createHash } from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCashfreeConfig } from '@/lib/cashfree';
import { getClientIp, checkRateLimitDistributed } from '@/lib/auth';
import { getCustomerSessionFromRequest, verifyOrderAccessToken, ORDER_ACCESS_COOKIE_NAME } from '@/lib/customerAuth';
import { claimCheckoutIdempotencyKey, releaseCheckoutIdempotencyKey } from '@/lib/distributedSecurity';
import { STORE_ORIGIN, purchaseEvent } from '@/lib/ecommerce-analytics';
import { META_CONSENT_COOKIE, META_PIXEL_ID, validMetaCookie } from '@/lib/meta-pixel';

// Log only fixed diagnostic labels and numeric status codes. No order numbers,
// customer identifiers, cookies, request bodies, tokens, amounts or Meta response text.
const result = (sent: boolean, status: number, reason: string) => {
  console.info('[meta-purchase]', { sent, status, reason });
  return NextResponse.json({ sent }, { status, headers: { 'Cache-Control': 'no-store' } });
};

// A server-generated input is used only by the already-authorized checkout
// verification handler. The same ownership, consent, payment and idempotency
// checks apply regardless of entry point.
type VerifiedCheckoutInput = { orderNumber: string; token?: unknown };
export async function reportMetaPurchase(req: NextRequest, verifiedInput?: VerifiedCheckoutInput) {
  const secret = process.env.META_CAPI_ACCESS_TOKEN?.trim();
  if (process.env.VERCEL_ENV !== 'production') return result(false, 503, 'not_production');
  if (!secret) return result(false, 503, 'missing_capi_token');
  if (getCashfreeConfig().env !== 'production') return result(false, 503, 'cashfree_not_production');
  if (req.headers.get('origin') !== STORE_ORIGIN) return result(false, 403, 'origin_not_allowed');
  if (req.cookies.get(META_CONSENT_COOKIE)?.value !== 'allow') return result(false, 403, 'advertising_consent_missing');
  const fbp = validMetaCookie(req.cookies.get('_fbp')?.value, 'fbp');
  const fbc = validMetaCookie(req.cookies.get('_fbc')?.value, 'fbc');
  const agent = req.headers.get('user-agent');
  // Do not fabricate matching data or fall back to names, email or phone.
  if (!fbp && !fbc) return result(false, 200, 'meta_browser_identifier_missing');
  if (!agent || agent.length > 1000) return result(false, 200, 'user_agent_missing_or_invalid');
  try {
    const limit = await checkRateLimitDistributed('meta-purchase:' + getClientIp(req), 20, 60_000);
    if (!limit.allowed) return result(false, 429, 'rate_limited');
    const body = verifiedInput ?? await req.json();
    const orderNumber = typeof body?.orderNumber === 'string' ? body.orderNumber : '';
    const token = typeof body?.token === 'string' && body.token.length <= 2000 ? body.token : '';
    if (!/^KHF-ORD-[A-Z0-9-]{1,50}$/.test(orderNumber)) return result(false, 400, 'invalid_order_reference');
    const order = await prisma.order.findUnique({ where: { orderNumber }, select: {
      id: true, customerId: true, orderNumber: true, createdAt: true, paymentStatus: true,
      orderStatus: true, paymentMethod: true, cashfreePaymentId: true, cashfreeOrderId: true,
      subtotal: true, discount: true, shippingFee: true, total: true, currency: true,
      items: { select: { productId: true, weightVariant: true, quantity: true, unitPrice: true, totalPrice: true } },
      payments: { select: { provider: true, status: true, amount: true, currency: true, paidAt: true } },
    } });
    if (!order) return result(false, 403, 'order_not_available');
    const session = await getCustomerSessionFromRequest(req);
    const tokenOwner = verifyOrderAccessToken(token, order.orderNumber) ||
      verifyOrderAccessToken(req.cookies.get(ORDER_ACCESS_COOKIE_NAME)?.value || '', order.orderNumber);
    if (session?.id !== order.customerId && tokenOwner?.customerId !== order.customerId) return result(false, 403, 'order_not_authorized');
    const now = Date.now();
    if (order.paymentMethod !== 'CASHFREE' || !order.cashfreeOrderId) return result(false, 200, 'unsupported_payment_method');
    if (now - order.createdAt.getTime() > 24 * 60 * 60 * 1000 || order.createdAt.getTime() > now) return result(false, 200, 'order_outside_reporting_window');
    const payment = order.payments.find(p => p.provider === 'CASHFREE' && p.status === 'PAID' &&
      p.currency === 'INR' && Math.round(p.amount * 100) === Math.round(order.total * 100) &&
      p.paidAt && p.paidAt.getTime() <= now && now - p.paidAt.getTime() <= 24 * 60 * 60 * 1000);
    if (!payment?.paidAt) return result(false, 200, 'verified_full_payment_not_found');
    const eventId = createHash('sha256').update('khf-meta-v1:' + order.id).digest('hex');
    const data = purchaseEvent(order, eventId);
    if (!data || order.total <= 0) return result(false, 200, 'order_not_eligible_or_totals_mismatch');
    if (data.items.some(item => !/^p[12]-(250g|500g|1kg)$/.test(item.item_id))) return result(false, 200, 'unsupported_catalog_item');
    const key = 'meta-purchase:' + eventId;
    if (!(await claimCheckoutIdempotencyKey(key, 72 * 60 * 60))) return result(false, 409, 'already_claimed');
    try {
      const response = await fetch('https://graph.facebook.com/v25.0/' + META_PIXEL_ID + '/events', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + secret },
        signal: AbortSignal.timeout(7000),
        body: JSON.stringify({ data: [{
          event_name: 'Purchase', event_id: eventId, event_time: Math.floor(payment.paidAt.getTime() / 1000),
          action_source: 'website', event_source_url: STORE_ORIGIN + '/order-confirmation',
          user_data: { client_user_agent: agent, ...(fbp ? { fbp } : {}), ...(fbc ? { fbc } : {}) },
          custom_data: {
            currency: 'INR', value: Math.round(order.total * 100) / 100, content_type: 'product',
            content_ids: [...new Set(data.items.map(item => item.item_id))],
            contents: data.items.map(item => ({ id: item.item_id, quantity: item.quantity, item_price: item.price })),
            num_items: data.items.reduce((sum, item) => sum + item.quantity, 0),
          },
        }] }),
      });
      const reply = await response.json();
      if (!response.ok || !(Number(reply.events_received) >= 1)) {
        const code = reply?.error?.code;
        const subcode = reply?.error?.error_subcode;
        console.warn('[meta-purchase] provider_rejected', {
          status: response.status,
          ...(typeof code === 'number' && Number.isSafeInteger(code) ? { code } : {}),
          ...(typeof subcode === 'number' && Number.isSafeInteger(subcode) ? { subcode } : {}),
        });
        throw new Error('Meta delivery failed');
      }
      return result(true, 200, 'accepted_by_meta');
    } catch {
      await releaseCheckoutIdempotencyKey(key);
      return result(false, 502, 'meta_delivery_failed');
    }
  } catch { return result(false, 500, 'internal_error'); }
}

/** Schedule only after a successful, customer-authorized checkout verification. */
export function scheduleMetaPurchaseFromVerifiedCheckout(req: NextRequest, orderNumber: string, token: unknown) {
  try {
    after(async () => {
      try {
        console.info('[meta-purchase] verified_checkout_trigger');
        await reportMetaPurchase(req, { orderNumber, token });
      } catch {
        console.info('[meta-purchase] verified_checkout_trigger_failed');
      }
    });
  } catch {
    // A platform scheduling failure must never change the payment response.
    console.info('[meta-purchase] scheduling_unavailable');
  }
}
