import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCashfreeConfig, getCashfreeOrder } from '@/lib/cashfree';
import { getCustomerSessionFromRequest, ORDER_ACCESS_COOKIE_NAME, verifyOrderAccessToken } from '@/lib/customerAuth';
import { checkRateLimitDistributed, getClientIp } from '@/lib/auth';
import { GOOGLE_REVIEWS_MERCHANT_ID, REVIEW_ORIGIN, recentReviewDate, realReviewEmail, estimateReviewDeliveryDate, type ReviewOptIn } from '@/lib/google-customer-reviews';

const response = (status: number, payload: ReviewOptIn | null = null) => NextResponse.json({ optIn: payload }, {
  status, headers: { 'Cache-Control': 'private, no-store' },
});

export async function POST(req: NextRequest) {
  if (process.env.VERCEL_ENV !== 'production' || getCashfreeConfig().env !== 'production') return response(503);
  if (req.nextUrl.origin !== REVIEW_ORIGIN || req.headers.get('origin') !== REVIEW_ORIGIN) return response(403);
  try {
    const rate = await checkRateLimitDistributed('gcr-opt-in:' + getClientIp(req), 12, 60_000);
    if (!rate.allowed) return response(429);
    const { orderNumber } = await req.json();
    if (typeof orderNumber !== 'string' || !/^KHF-ORD-[A-Z0-9-]{1,45}$/.test(orderNumber)) return response(400);
    const order = await prisma.order.findUnique({ where: { orderNumber }, select: {
      id: true, orderNumber: true, customerId: true, createdAt: true, orderStatus: true,
      paymentStatus: true, paymentMethod: true, cashfreeOrderId: true, cashfreePaymentId: true,
      currency: true, total: true, advanceAmount: true,
      shippingAddress: { select: { pincode: true } },
      payments: { select: { provider: true, currency: true, status: true, amount: true, paidAt: true, cashfreeOrderId: true, cashfreePaymentId: true } },
    } });
    if (!order) return response(403);
    const owner = await getCustomerSessionFromRequest(req);
    const token = verifyOrderAccessToken(req.cookies.get(ORDER_ACCESS_COOKIE_NAME)?.value || '', order.orderNumber);
    // Only an already authenticated customer/order cookie; never admin or URL token.
    if (owner?.id !== order.customerId && token?.customerId !== order.customerId) return response(403);
    if (!recentReviewDate(order.createdAt) || ['CANCELLED', 'RETURNED'].includes(order.orderStatus)
      || order.currency !== 'INR' || !order.cashfreeOrderId || !order.cashfreePaymentId) return response(200);
    const cod = order.paymentMethod === 'COD';
    if (!(cod ? ['COD_ADVANCE_PAID', 'COD_BALANCE_PENDING', 'FULLY_PAID'] : ['PAID', 'FULLY_PAID']).includes(order.paymentStatus)
      || (!cod && order.paymentMethod !== 'CASHFREE')) return response(200);
    const expected = cod ? order.advanceAmount : order.total;
    if (typeof expected !== 'number' || !Number.isFinite(expected) || expected <= 0) return response(200);
    const payment = order.payments.find(p => p.provider === 'CASHFREE' && p.currency === 'INR' && p.status === 'PAID'
      && p.cashfreeOrderId === order.cashfreeOrderId && p.cashfreePaymentId === order.cashfreePaymentId
      && Math.round(p.amount * 100) === Math.round(expected * 100) && recentReviewDate(p.paidAt));
    if (!payment?.paidAt) return response(200);

    // The Customer record can pre-date this checkout and contain a different email.
    // Use the email supplied for THIS order to Cashfree, via a read-only provider call.
    const gateway = await getCashfreeOrder(order.cashfreeOrderId) as Awaited<ReturnType<typeof getCashfreeOrder>> & {
      customer_details?: { customer_id?: string; customer_email?: string };
    };
    if (gateway.order_id !== order.cashfreeOrderId || gateway.order_status !== 'PAID' || gateway.order_currency !== 'INR'
      || gateway.customer_details?.customer_id !== order.customerId
      || Math.round(gateway.order_amount * 100) !== Math.round(expected * 100)) return response(200);
    const email = realReviewEmail(gateway.customer_details?.customer_email);
    const estimated = estimateReviewDeliveryDate(payment.paidAt, order.shippingAddress?.pincode || '');
    if (!email || !estimated) return response(200);
    return response(200, { merchant_id: GOOGLE_REVIEWS_MERCHANT_ID, order_id: order.orderNumber,
      email, delivery_country: 'IN', estimated_delivery_date: estimated });
  } catch {
    // The survey is optional and cannot interfere with order confirmation.
    return response(503);
  }
}
