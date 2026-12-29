import { afterEach, describe, expect, it, vi } from 'vitest';
import { terminateCashfreeOrder } from '@/lib/cashfree';

describe('Cashfree order termination API', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it('uses authenticated idempotent PATCH and does not mistake an asynchronous request for completion', async () => {
    vi.stubEnv('CASHFREE_CLIENT_ID', 'test-client');
    vi.stubEnv('CASHFREE_CLIENT_SECRET', 'test-secret');
    vi.stubEnv('CASHFREE_ENV', 'sandbox');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      order_id: 'KHF-ORD-123', order_status: 'TERMINATION_REQUESTED',
    }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = await terminateCashfreeOrder('KHF-ORD-123');
    expect(result.order_status).toBe('TERMINATION_REQUESTED');
    await terminateCashfreeOrder('KHF-ORD-123');
    expect(fetchMock).toHaveBeenCalledWith('https://sandbox.cashfree.com/pg/orders/KHF-ORD-123', expect.objectContaining({
      method: 'PATCH', body: JSON.stringify({ order_status: 'TERMINATED' }), cache: 'no-store',
      headers: expect.objectContaining({ 'x-api-version': '2023-08-01', 'x-client-id': 'test-client', 'x-client-secret': 'test-secret' }),
    }));
    const first = (fetchMock.mock.calls[0] as any)[1].headers['x-idempotency-key'];
    expect(first).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-5[a-f0-9]{3}-8[a-f0-9]{3}-[a-f0-9]{12}$/);
    expect((fetchMock.mock.calls[1] as any)[1].headers['x-idempotency-key']).toBe(first);
    await expect(terminateCashfreeOrder('../invalid')).rejects.toThrow('Invalid Cashfree order reference');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('does not imply closure when HTTP fails', async () => {
    vi.stubEnv('CASHFREE_CLIENT_ID', 'test-client');
    vi.stubEnv('CASHFREE_CLIENT_SECRET', 'test-secret');
    vi.stubEnv('CASHFREE_ENV', 'sandbox');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 409 })));
    await expect(terminateCashfreeOrder('KHF-ORD-123')).rejects.toThrow('HTTP 409');
  });
});
