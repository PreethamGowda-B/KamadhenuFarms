import { NextRequest } from 'next/server';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { estimateReviewDeliveryDate, realReviewEmail, REVIEW_ORIGIN } from '@/lib/google-customer-reviews';
const m = vi.hoisted(() => ({ order: vi.fn(), session: vi.fn(), token: vi.fn(), limit: vi.fn(), config: vi.fn(), gateway: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { order: { findUnique: m.order } } }));
vi.mock('@/lib/auth', () => ({ getClientIp: () => 'test-ip', checkRateLimitDistributed: m.limit }));
vi.mock('@/lib/cashfree', () => ({ getCashfreeConfig: m.config, getCashfreeOrder: m.gateway }));
vi.mock('@/lib/customerAuth', () => ({ getCustomerSessionFromRequest: m.session, verifyOrderAccessToken: m.token, ORDER_ACCESS_COOKIE_NAME: 'test-order' }));
import { POST } from '@/app/api/customer-reviews/opt-in/route';

const now = Date.parse('2027-01-02T08:30:00Z');
const orderNumber = 'KHF-ORD-2027-1';
const payment = { provider: 'CASHFREE', status: 'PAID', currency: 'INR', amount: 548, cashfreeOrderId: orderNumber, cashfreePaymentId: 'test-payment', paidAt: new Date(now - 30000) };
const order = { id: 'test-private-id', customerId: 'test-customer', orderNumber, createdAt: new Date(now - 60000), orderStatus: 'CONFIRMED', paymentStatus: 'PAID', paymentMethod: 'CASHFREE', currency: 'INR', total: 548, advanceAmount: 0, cashfreePaymentId: 'test-payment', cashfreeOrderId: orderNumber, shippingAddress: { pincode: '560001' }, payments: [payment] };
const gateway = { order_id: orderNumber, order_status: 'PAID', order_currency: 'INR', order_amount: 548, customer_details: { customer_id: order.customerId, customer_email: 'buyer@example.com' } };
function request(origin = REVIEW_ORIGIN) { return new NextRequest(REVIEW_ORIGIN + '/api/customer-reviews/opt-in', { method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body: JSON.stringify({ orderNumber, token: 'ignored-private-token' }) }); }
async function payload() { return (await (await POST(request())).json()).optIn; }
beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(now); vi.stubEnv('VERCEL_ENV', 'production');
  m.order.mockResolvedValue(order); m.session.mockResolvedValue({ id: order.customerId }); m.token.mockReturnValue(null);
  m.limit.mockResolvedValue({ allowed: true }); m.config.mockReturnValue({ env: 'production' }); m.gateway.mockResolvedValue(gateway);
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); });

describe('Google Customer Reviews, verified checkout only', () => {
  it('returns the required review fields and nothing else, using actual checkout email', async () => {
    expect(await payload()).toEqual({ merchant_id: 5944084670, order_id: orderNumber, email: 'buyer@example.com', delivery_country: 'IN', estimated_delivery_date: '2027-01-07' });
    expect(m.gateway).toHaveBeenCalledWith(orderNumber);
  });
  it('rejects unauthorized, preview and wrong origin without querying the payment provider', async () => {
    m.session.mockResolvedValue(null); expect((await POST(request())).status).toBe(403);
    expect((await POST(request('https://unrelated.example'))).status).toBe(403);
    vi.stubEnv('VERCEL_ENV', 'preview'); expect((await POST(request())).status).toBe(503);
    expect(m.gateway).not.toHaveBeenCalled();
  });
  it('never invites unpaid, cancelled, stale or mismatched transactions', async () => {
    for (const bad of [{ ...order, paymentStatus: 'PAYMENT_PENDING' }, { ...order, orderStatus: 'CANCELLED' }, { ...order, paymentStatus: 'REFUNDED' }, { ...order, createdAt: new Date(now - 86400001) }, { ...order, payments: [{ ...payment, amount: 1 }] }]) {
      m.order.mockResolvedValue(bad); expect(await payload()).toBeNull();
    }
    expect(m.gateway).not.toHaveBeenCalled();
  });
  it('excludes placeholder emails and verifies the gateway order and customer match', async () => {
    m.gateway.mockResolvedValue({ ...gateway, customer_details: { ...gateway.customer_details, customer_email: '9876543210@kamadhenuhoneyfarms.in' } }); expect(await payload()).toBeNull();
    m.gateway.mockResolvedValue({ ...gateway, customer_details: { ...gateway.customer_details, customer_id: 'other' } }); expect(await payload()).toBeNull();
    m.gateway.mockResolvedValue({ ...gateway, order_status: 'ACTIVE' }); expect(await payload()).toBeNull();
  });
  it('supports a confirmed COD advance without treating it as fully paid or requesting more money', async () => {
    m.order.mockResolvedValue({ ...order, paymentMethod: 'COD', paymentStatus: 'COD_ADVANCE_PAID', advanceAmount: 274, payments: [{ ...payment, amount: 274 }] });
    m.gateway.mockResolvedValue({ ...gateway, order_amount: 274 }); expect(await payload()).toMatchObject({ order_id: orderNumber });
  });
  it('handles invalid email, optional email and regional delivery estimates', () => {
    for (const invalid of ['', null, 'not-an-email', '1234567890@kamadhenuhoneyfarms.in']) expect(realReviewEmail(invalid)).toBeNull();
    expect(realReviewEmail(' Buyer@Example.com ')).toBe('buyer@example.com');
    expect(estimateReviewDeliveryDate(new Date(now), '110001')).toBe('2027-01-12');
    expect(estimateReviewDeliveryDate(new Date(now), '000000')).toBeNull();
  });
});
