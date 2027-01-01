import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(), session: vi.fn(), token: vi.fn(), claim: vi.fn(), release: vi.fn(), limit: vi.fn(), cashfree: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: { order: { findUnique: mocks.findUnique } } }));
vi.mock('@/lib/cashfree', () => ({ getCashfreeConfig: mocks.cashfree }));
vi.mock('@/lib/auth', () => ({ getClientIp: () => 'test', checkRateLimitDistributed: mocks.limit }));
vi.mock('@/lib/customerAuth', () => ({ getCustomerSessionFromRequest: mocks.session, verifyOrderAccessToken: mocks.token, ORDER_ACCESS_COOKIE_NAME: 'test_token' }));
vi.mock('@/lib/distributedSecurity', () => ({ claimCheckoutIdempotencyKey: mocks.claim, releaseCheckoutIdempotencyKey: mocks.release }));
import { POST } from '@/app/api/analytics/purchase/route';

const origin = 'https://www.kamadhenuhoneyfarms.in';
const now = Date.now();
const order = {
  id: 'internal-order-id', customerId: 'owner', orderNumber: 'KHF-ORD-2026-11', createdAt: new Date(now - 5000),
  paymentStatus: 'PAID', orderStatus: 'CONFIRMED', paymentMethod: 'CASHFREE', cashfreePaymentId: 'private-payment',
  cashfreeOrderId: 'private-gateway-id', subtotal: 449, discount: 0, shippingFee: 125, total: 574, currency: 'INR',
  items: [{ productId: 'p1', weightVariant: '500g', quantity: 1, unitPrice: 449, totalPrice: 449 }],
  payments: [{ provider: 'CASHFREE', status: 'PAID', amount: 574, currency: 'INR', paidAt: new Date(now - 1000),
    cashfreeOrderId: 'private-gateway-id', cashfreePaymentId: 'private-payment' }],
};
const context = { clientId: '123456.1798189900', sessionId: Math.floor(now / 1000) - 10, capturedAt: now - 1000 };
const fetchMock = vi.fn();

function request(cookie = 'khf_analytics_consent_v2=allow', from = origin) {
  return new NextRequest(origin + '/api/analytics/purchase', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: from, cookie },
    body: JSON.stringify({ orderNumber: order.orderNumber, token: 'private-token', context, value: 1, email: 'private@example.com' }),
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('GA4_MEASUREMENT_API_SECRET', 'fake-test-secret');
  vi.stubGlobal('fetch', fetchMock);
  mocks.cashfree.mockReturnValue({ env: 'production' });
  mocks.limit.mockResolvedValue({ allowed: true });
  mocks.findUnique.mockResolvedValue(order);
  mocks.session.mockResolvedValue({ id: 'owner' });
  mocks.claim.mockResolvedValue(true);
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
});
afterEach(() => {
  vi.unstubAllEnvs(); vi.unstubAllGlobals();
});

describe('purchase analytics endpoint', () => {
  it('is disabled without API secret, on preview or sandbox', async () => {
    vi.stubEnv('GA4_MEASUREMENT_API_SECRET', '');
    expect((await POST(request())).status).toBe(503);
    vi.stubEnv('GA4_MEASUREMENT_API_SECRET', 'fake-test-secret');
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect((await POST(request())).status).toBe(503);
    vi.stubEnv('VERCEL_ENV', 'production');
    mocks.cashfree.mockReturnValue({ env: 'sandbox' });
    expect((await POST(request())).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('rejects missing consent, wrong origin, or wrong order owner', async () => {
    expect((await POST(request(''))).status).toBe(403);
    expect((await POST(request('khf_analytics_consent_v2=allow', 'https://untrusted.example'))).status).toBe(403);
    mocks.session.mockResolvedValue({ id: 'other-customer' });
    expect((await POST(request())).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('does not count pending, unverified or partially paid orders', async () => {
    mocks.findUnique.mockResolvedValue({ ...order, paymentStatus: 'COD_ADVANCE_PAID' });
    expect(await (await POST(request())).json()).toEqual({ sent: false });
    mocks.findUnique.mockResolvedValue({ ...order, payments: [] });
    expect(await (await POST(request())).json()).toEqual({ sent: false });
    mocks.findUnique.mockResolvedValue({ ...order, payments: [{ ...order.payments[0], cashfreePaymentId: 'another-payment' }] });
    expect(await (await POST(request())).json()).toEqual({ sent: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('sends verified net revenue and public SKU only with advertising consent denied', async () => {
    expect(await (await POST(request())).json()).toEqual({ sent: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url.origin + url.pathname).toBe('https://www.google-analytics.com/mp/collect');
    const payload = JSON.parse(opts.body);
    expect(payload.events[0]).toMatchObject({ name: 'purchase', params: { value: 449, shipping: 125, currency: 'INR', items: [{ item_id: 'p1-500g' }] } });
    expect(payload.consent).toEqual({ ad_user_data: 'DENIED', ad_personalization: 'DENIED' });
    expect(JSON.stringify(payload)).not.toMatch(/private|owner|internal-order-id|KHF-ORD/);
  });
  it('suppresses duplicate requests and releases the claim on transport failure', async () => {
    mocks.claim.mockResolvedValue(false);
    expect((await POST(request())).status).toBe(409);
    expect(fetchMock).not.toHaveBeenCalled();
    mocks.claim.mockResolvedValue(true);
    fetchMock.mockRejectedValueOnce(new Error('offline'));
    expect((await POST(request())).status).toBe(502);
    expect(mocks.release).toHaveBeenCalledTimes(1);
  });
});
