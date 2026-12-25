import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCashfreeConfig } from '@/lib/cashfree';
import { getClientIp, checkRateLimitDistributed } from '@/lib/auth';
import { getCustomerSessionFromRequest, verifyOrderAccessToken, ORDER_ACCESS_COOKIE_NAME } from '@/lib/customerAuth';
import { claimCheckoutIdempotencyKey, releaseCheckoutIdempotencyKey } from '@/lib/distributedSecurity';
import { ANALYTICS_CONSENT_COOKIE, STORE_ORIGIN, parseAnalyticsContext, purchaseEvent } from '@/lib/ecommerce-analytics';
import { MEASUREMENT_ID } from '@/lib/store-analytics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const result = (sent: boolean, status = 200) => NextResponse.json({ sent }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: NextRequest) {
  const secret = process.env.GA4_MEASUREMENT_API_SECRET?.trim();
  if (process.env.VERCEL_ENV !== 'production' || !secret || getCashfreeConfig().env !== 'production') return result(false, 503);
  if (req.headers.get('origin') !== STORE_ORIGIN || req.cookies.get(ANALYTICS_CONSENT_COOKIE)?.value !== 'allow') return result(false, 403);
  try {
    const limit = await checkRateLimitDistributed('ga4-purchase:' + getClientIp(req), 20, 60_000);
    if (!limit.allowed) return result(false, 429);
    const body = await req.json();
    const orderNumber = typeof body?.orderNumber === 'string' ? body.orderNumber : '';
    const token = typeof body?.token === 'string' && body.token.length <= 2000 ? body.token : '';
    const context = parseAnalyticsContext(body?.context);
    if (!/^KHF-ORD-[A-Z0-9-]{1,50}$/.test(orderNumber) || !context) return result(false, 400);
    // Retrieve authoritative data; never trust client prices, statuses or customer-supplied items.
    const order = await prisma.order.findUnique({ where: { orderNumber }, select: {
      id: true, customerId: true, orderNumber: true, createdAt: true, paymentStatus: true,
      orderStatus: true, paymentMethod: true, cashfreePaymentId: true, cashfreeOrderId: true,
      subtotal: true, discount: true, shippingFee: true, total: true, currency: true,
      items: { select: { productId: true, weightVariant: true, quantity: true, unitPrice: true, totalPrice: true } },
      payments: { select: { provider: true, status: true, amount: true, currency: true, paidAt: true } },
    } });
    if (!order) return result(false, 403);
    const session = await getCustomerSessionFromRequest(req);
    const tokenOwner = verifyOrderAccessToken(token, order.orderNumber) ||
      verifyOrderAccessToken(req.cookies.get(ORDER_ACCESS_COOKIE_NAME)?.value || '', order.orderNumber);
    if (session?.id !== order.customerId && tokenOwner?.customerId !== order.customerId) return result(false, 403);
    // Only recent verified live Cashfree orders; never count historical invoices or test/partial payments.
    if (!order.cashfreeOrderId || Date.now() - order.createdAt.getTime() > 24 * 60 * 60 * 1000) return result(false);
    const verified = order.payments.some(p => p.provider === 'CASHFREE' && ['PAID', 'FULLY_PAID', 'COD_ADVANCE_PAID'].includes(p.status) && p.currency === 'INR' && p.paidAt && Date.now() - p.paidAt.getTime() <= 24 * 60 * 60 * 1000);
    if (!verified) return result(false);
    const transactionId = createHash('sha256').update('khf-ga4-v1:' + order.id).digest('hex');
    const params = purchaseEvent(order, transactionId);
    if (!params) return result(false);
    // For normal online payments, the confirmed bank payment must match the payable total.
    if (order.paymentMethod === 'CASHFREE' && !order.payments.some(p => p.provider === 'CASHFREE' && p.status === 'PAID' && p.currency === 'INR' && Math.round(p.amount * 100) === Math.round(order.total * 100))) return result(false);
    const key = 'ga4-purchase:' + transactionId;
    if (!(await claimCheckoutIdempotencyKey(key, 72 * 60 * 60))) return result(false, 409);
    try {
      const url = new URL('https://www.google-analytics.com/mp/collect');
      url.searchParams.set('measurement_id', MEASUREMENT_ID);
      url.searchParams.set('api_secret', secret);
      const response = await fetch(url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(7000),
        body: JSON.stringify({
          client_id: context.clientId,
          consent: { ad_user_data: 'DENIED', ad_personalization: 'DENIED' },
          events: [{ name: 'purchase', params: { ...params, session_id: context.sessionId, engagement_time_msec: 1 } }],
        }),
      });
      if (!response.ok) throw new Error('GA delivery failed');
      return result(true);
    } catch {
      await releaseCheckoutIdempotencyKey(key);
      return result(false, 502);
    }
  } catch {
    // Do not log tokens, customer details, or the Measurement Protocol secret.
    return result(false, 500);
  }
}
