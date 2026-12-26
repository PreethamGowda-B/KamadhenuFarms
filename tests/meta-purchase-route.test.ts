import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  after: vi.fn(), findUnique: vi.fn(), session: vi.fn(), token: vi.fn(), claim: vi.fn(), release: vi.fn(), limit: vi.fn(), cashfree: vi.fn(),
}));
vi.mock('next/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/server')>()), after: mocks.after }));
vi.mock('@/lib/prisma', () => ({ prisma: { order: { findUnique: mocks.findUnique } } }));
vi.mock('@/lib/cashfree', () => ({ getCashfreeConfig: mocks.cashfree }));
vi.mock('@/lib/auth', () => ({ getClientIp: () => 'test', checkRateLimitDistributed: mocks.limit }));
vi.mock('@/lib/customerAuth', () => ({ getCustomerSessionFromRequest: mocks.session, verifyOrderAccessToken: mocks.token, ORDER_ACCESS_COOKIE_NAME: 'test_token' }));
vi.mock('@/lib/distributedSecurity', () => ({ claimCheckoutIdempotencyKey: mocks.claim, releaseCheckoutIdempotencyKey: mocks.release }));
import { POST } from '@/app/api/analytics/meta-purchase/route';
import { scheduleMetaPurchaseFromVerifiedCheckout } from '@/lib/meta-purchase-server';

const origin = 'https://www.kamadhenuhoneyfarms.in';
const now = Date.now();
const order = {
  id: 'internal-order-id', customerId: 'owner', orderNumber: 'KHF-ORD-2026-11', createdAt: new Date(now - 5000),
  paymentStatus: 'PAID', orderStatus: 'CONFIRMED', paymentMethod: 'CASHFREE', cashfreePaymentId: 'private-payment',
  cashfreeOrderId: 'private-gateway-id', subtotal: 449, discount: 0, shippingFee: 125, total: 574, currency: 'INR',
  items: [{ productId: 'p1', weightVariant: '500g', quantity: 1, unitPrice: 449, totalPrice: 449 }],
  payments: [{ provider: 'CASHFREE', status: 'PAID', amount: 574, currency: 'INR', paidAt: new Date(now - 1000) }],
};
const context = { clientId: '123456.1798189900', sessionId: Math.floor(now / 1000) - 10, capturedAt: now - 1000 };
const fetchMock = vi.fn();

function request(cookie = 'khf_meta_marketing_consent_v1=allow; _fbp=fb.1.1798189900000.123456', from = origin) {
  return new NextRequest(origin + '/api/analytics/meta-purchase', {
    method: 'POST', headers: { 'content-type': 'application/json', origin: from, cookie, 'user-agent':'Test browser' },
    body: JSON.stringify({ orderNumber: order.orderNumber, token: 'private-token', context, value: 1, email: 'private@example.com' }),
  });
}
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('VERCEL_ENV', 'production');
  vi.stubEnv('META_CAPI_ACCESS_TOKEN', 'fake-test-secret');
  vi.stubGlobal('fetch', fetchMock);
  mocks.cashfree.mockReturnValue({ env: 'production' });
  mocks.limit.mockResolvedValue({ allowed: true });
  mocks.findUnique.mockResolvedValue(order);
  mocks.session.mockResolvedValue({ id: 'owner' });
  mocks.claim.mockResolvedValue(true);
  fetchMock.mockResolvedValue(new Response(JSON.stringify({events_received:1}),{status:200}));
});
afterEach(() => {
  vi.unstubAllEnvs(); vi.unstubAllGlobals();
});

describe('Meta purchase endpoint', () => {
  it('is disabled without API secret, on preview or sandbox', async () => {
    vi.stubEnv('META_CAPI_ACCESS_TOKEN', '');
    expect((await POST(request())).status).toBe(503);
    vi.stubEnv('META_CAPI_ACCESS_TOKEN', 'fake-test-secret');
    vi.stubEnv('VERCEL_ENV', 'preview');
    expect((await POST(request())).status).toBe(503);
    vi.stubEnv('VERCEL_ENV', 'production');
    mocks.cashfree.mockReturnValue({ env: 'sandbox' });
    expect((await POST(request())).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('rejects missing consent, wrong origin, or wrong order owner', async () => {
    expect((await POST(request(''))).status).toBe(403);
    expect((await POST(request('khf_meta_marketing_consent_v1=allow', 'https://untrusted.example'))).status).toBe(403);
    mocks.session.mockResolvedValue({ id: 'other-customer' });
    expect((await POST(request())).status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('does not count pending, unverified or partially paid orders', async () => {
    mocks.findUnique.mockResolvedValue({ ...order, paymentStatus: 'COD_ADVANCE_PAID' });
    expect(await (await POST(request())).json()).toEqual({ sent: false });
    mocks.findUnique.mockResolvedValue({ ...order, payments: [] });
    expect(await (await POST(request())).json()).toEqual({ sent: false });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('only sends verified totals and public SKU data, never checkout PII', async () => {
    expect(await (await POST(request())).json()).toEqual({ sent: true });
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe('https://graph.facebook.com/v25.0/1543505327593335/events');
    expect(opts.headers.Authorization).toBe('Bearer fake-test-secret');
    const payload = JSON.parse(opts.body);
    expect(payload.data[0]).toMatchObject({ event_name: 'Purchase', custom_data: { value: 574, currency: 'INR', content_ids: ['p1-500g'] } });
    expect(payload.data[0].event_source_url).toBe(origin+'/order-confirmation');
    expect(JSON.stringify(payload)).not.toMatch(/private|owner|internal-order-id|KHF-ORD/);
  });
  it('skips missing identifiers, wrong payment totals and COD', async () => {
    expect(await (await POST(request('khf_meta_marketing_consent_v1=allow'))).json()).toEqual({sent:false});
    mocks.findUnique.mockResolvedValue({...order, payments:[{...order.payments[0],amount:1}]});
    expect(await (await POST(request())).json()).toEqual({sent:false});
    mocks.findUnique.mockResolvedValue({...order,paymentMethod:'COD'});
    expect(await (await POST(request())).json()).toEqual({sent:false});
    expect(fetchMock).not.toHaveBeenCalled();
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

it('logs fixed reasons and numeric provider errors, never private payloads', async () => {
  const info = vi.spyOn(console, 'info').mockImplementation(() => {});
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    await POST(request('khf_meta_marketing_consent_v1=allow'));
    expect(info).toHaveBeenCalledWith('[meta-purchase]', {sent:false,status:200,reason:'meta_browser_identifier_missing'});
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({
      error:{code:190,error_subcode:463,message:'secret response with private-token and private@example.com'}
    }), {status:400}));
    expect((await POST(request())).status).toBe(502);
    expect(warn).toHaveBeenCalledWith('[meta-purchase] provider_rejected',{status:400,code:190,subcode:463});
    expect(info).toHaveBeenCalledWith('[meta-purchase]',{sent:false,status:502,reason:'meta_delivery_failed'});
    expect(JSON.stringify([info.mock.calls,warn.mock.calls])).not.toMatch(/private|owner|internal-order-id|KHF-ORD|fake-test-secret/);
  } finally { info.mockRestore(); warn.mockRestore(); }
});

it('verified checkout schedules a non-blocking server report using the same checks', async()=>{
  const req = request();
  await req.json(); // Verify handler already consumed the request body.
  scheduleMetaPurchaseFromVerifiedCheckout(req,order.orderNumber,'private-token');
  expect(mocks.after).toHaveBeenCalledTimes(1);
  expect(fetchMock).not.toHaveBeenCalled();
  await mocks.after.mock.calls[0][0]();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).data[0].event_name).toBe('Purchase');
});
it('backup report does not bypass missing advertising consent or deduplication', async()=>{
  scheduleMetaPurchaseFromVerifiedCheckout(request(''),order.orderNumber,'private-token');
  await mocks.after.mock.calls[0][0]();
  expect(fetchMock).not.toHaveBeenCalled();
  mocks.claim.mockResolvedValue(false);
  scheduleMetaPurchaseFromVerifiedCheckout(request(),order.orderNumber,'private-token');
  await mocks.after.mock.calls[1][0]();
  expect(fetchMock).not.toHaveBeenCalled();
});
it('scheduling errors never throw into checkout verification', ()=>{
  mocks.after.mockImplementationOnce(()=>{throw Error('unavailable');});
  expect(()=>scheduleMetaPurchaseFromVerifiedCheckout(request(),order.orderNumber,'private-token')).not.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});
