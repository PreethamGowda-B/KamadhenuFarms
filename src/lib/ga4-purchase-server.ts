import { createHash } from 'node:crypto';
import { after, NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCashfreeConfig } from '@/lib/cashfree';
import { getClientIp, checkRateLimitDistributed } from '@/lib/auth';
import { getCustomerSessionFromRequest, verifyOrderAccessToken, ORDER_ACCESS_COOKIE_NAME } from '@/lib/customerAuth';
import { claimCheckoutIdempotencyKey, releaseCheckoutIdempotencyKey } from '@/lib/distributedSecurity';
import {
  ANALYTICS_CHECKOUT_CONTEXT_COOKIE, ANALYTICS_CONSENT_COOKIE, STORE_ORIGIN,
  CONTEXT_MAX_AGE_MS, parseAnalyticsContext, parseAnalyticsCheckoutContext, purchaseEvent
} from '@/lib/ecommerce-analytics';
import { MEASUREMENT_ID } from '@/lib/store-analytics';

type VerifiedCheckoutInput = { orderNumber: string; token?: unknown };
const result = (sent: boolean, status: number, reason: string) => {
  // Diagnostic labels only. Never log customer or order identifiers, GA client ID,
  // cookies, provider response text, request URLs or the Measurement Protocol secret.
  console.info('[ga4-purchase]', { sent, status, reason });
  return NextResponse.json({ sent }, { status, headers: { 'Cache-Control': 'no-store' } });
};

function verifiedCheckoutRequest(req: NextRequest) {
  const { origin, pathname } = req.nextUrl;
  if (origin !== STORE_ORIGIN) return false;
  return (req.method === 'GET' && pathname === '/api/checkout/return') ||
    (req.method === 'POST' && pathname === '/api/checkout/verify' &&
      req.headers.get('origin') === STORE_ORIGIN);
}

function recentDate(date: Date | null, now: number) {
  if (!date) return false;
  const time = date.getTime();
  return Number.isFinite(time) && time <= now && now - time <= CONTEXT_MAX_AGE_MS;
}

/** The receipt endpoint and verified checkout backup share one guarded delivery path. */
export async function reportGAPurchase(req: NextRequest, verifiedInput?: VerifiedCheckoutInput) {
  const secret = process.env.GA4_MEASUREMENT_API_SECRET?.trim();
  if (process.env.VERCEL_ENV !== 'production' || getCashfreeConfig().env !== 'production')
    return result(false, 503, 'not_live');
  if (!secret) return result(false, 503, 'missing_measurement_secret');
  if (req.cookies.get(ANALYTICS_CONSENT_COOKIE)?.value !== 'allow') return result(false, 403, 'consent_missing');
  if (verifiedInput ? !verifiedCheckoutRequest(req) : req.headers.get('origin') !== STORE_ORIGIN)
    return result(false, 403, 'origin_not_allowed');

  try {
    const limit = await checkRateLimitDistributed('ga4-purchase:' + getClientIp(req), 20, 60_000);
    if (!limit.allowed) return result(false, 429, 'rate_limited');
    const body = verifiedInput ?? await req.json();
    const orderNumber = typeof body?.orderNumber === 'string' ? body.orderNumber : '';
    const token = typeof body?.token === 'string' && body.token.length <= 2000 ? body.token : '';
    const context = verifiedInput
      ? parseAnalyticsCheckoutContext(req.cookies.get(ANALYTICS_CHECKOUT_CONTEXT_COOKIE)?.value)
      : parseAnalyticsContext(body?.context);
    if (!/^KHF-ORD-[A-Z0-9-]{1,50}$/.test(orderNumber) || !context) return result(false, 400, 'invalid_reference_or_context');

    // Authoritative data, not client-provided totals, items, or payment claims.
    const order = await prisma.order.findUnique({ where: { orderNumber }, select: {
      id: true, customerId: true, orderNumber: true, createdAt: true, paymentStatus: true,
      orderStatus: true, paymentMethod: true, cashfreePaymentId: true, cashfreeOrderId: true,
      subtotal: true, discount: true, shippingFee: true, total: true, currency: true,
      codBalanceCollectedAt: true,
      items: { select: { productId: true, weightVariant: true, quantity: true, unitPrice: true, totalPrice: true } },
      payments: { select: { provider: true, status: true, amount: true, currency: true, paidAt: true,
        cashfreePaymentId: true, cashfreeOrderId: true } },
    } });
    if (!order) return result(false, 403, 'order_not_available');
    const owner = await getCustomerSessionFromRequest(req);
    const tokenOwner = verifyOrderAccessToken(token, order.orderNumber) ||
      verifyOrderAccessToken(req.cookies.get(ORDER_ACCESS_COOKIE_NAME)?.value || '', order.orderNumber);
    if (owner?.id !== order.customerId && tokenOwner?.customerId !== order.customerId)
      return result(false, 403, 'order_not_authorized');

    const now = Date.now();
    if (!order.cashfreeOrderId || !order.cashfreePaymentId || !recentDate(order.createdAt, now))
      return result(false, 200, 'outside_reporting_window_or_missing_payment');
    const transactionId = createHash('sha256').update('khf-ga4-v1:' + order.id).digest('hex');
    const params = purchaseEvent(order, transactionId);
    if (!params || order.total <= 0) return result(false, 200, 'order_not_eligible');

    // The recorded gateway IDs must match the order, and an online purchase must
    // have an exact INR payment. COD advances never count as purchases.
    const cashfreePayment = order.payments.find(p => p.provider === 'CASHFREE' && p.currency === 'INR' &&
      p.cashfreeOrderId === order.cashfreeOrderId && p.cashfreePaymentId === order.cashfreePaymentId &&
      p.status === 'PAID' && recentDate(p.paidAt, now) && Number.isFinite(p.amount) && p.amount > 0 &&
      (order.paymentMethod !== 'CASHFREE' || Math.round(p.amount * 100) === Math.round(order.total * 100)));
    if (!cashfreePayment?.paidAt) return result(false, 200, 'matching_verified_payment_not_found');
    const purchaseTime = order.paymentMethod === 'COD' ? order.codBalanceCollectedAt : cashfreePayment.paidAt;
    // A fully settled COD order must have its balance collection recorded; never
    // report the date of a half-payment as the date of the full purchase.
    if (order.paymentMethod === 'COD' && (!purchaseTime || !recentDate(purchaseTime, now)))
      return result(false, 200, 'cod_balance_not_verified');

    const key = 'ga4-purchase:' + transactionId;
    if (!(await claimCheckoutIdempotencyKey(key, 72 * 60 * 60))) return result(false, 409, 'already_claimed');
    try {
      const url = new URL('https://www.google-analytics.com/mp/collect');
      url.searchParams.set('measurement_id', MEASUREMENT_ID);
      url.searchParams.set('api_secret', secret);
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(7000),
        body: JSON.stringify({
          client_id: context.clientId,
          ...(purchaseTime ? { timestamp_micros: purchaseTime.getTime() * 1000 } : {}),
          consent: { ad_user_data: 'DENIED', ad_personalization: 'DENIED' },
          events: [{ name: 'purchase', params: { ...params, session_id: context.sessionId, engagement_time_msec: 1 } }],
        }),
      });
      if (!response.ok) throw new Error('GA delivery failed');
      // Google acknowledges HTTP receipt, not necessarily successful report ingestion.
      return result(true, 200, 'http_accepted');
    } catch {
      await releaseCheckoutIdempotencyKey(key);
      return result(false, 502, 'delivery_failed');
    }
  } catch { return result(false, 500, 'internal_error'); }
}

/** Call only from an already authorized, successful payment verification or return. */
export function scheduleGAPurchaseFromVerifiedCheckout(req: NextRequest, orderNumber: string, token: unknown) {
  try {
    // No work or new tracking when consent, recent context or canonical checkout is absent.
    if (!verifiedCheckoutRequest(req) || req.cookies.get(ANALYTICS_CONSENT_COOKIE)?.value !== 'allow' ||
        !parseAnalyticsCheckoutContext(req.cookies.get(ANALYTICS_CHECKOUT_CONTEXT_COOKIE)?.value)) return;
    after(async () => {
      try {
        await reportGAPurchase(req, { orderNumber, token });
      } catch { console.info('[ga4-purchase] backup_failed'); }
    });
  } catch { console.info('[ga4-purchase] scheduling_unavailable'); }
}
