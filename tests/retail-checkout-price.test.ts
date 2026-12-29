import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  tx: vi.fn(),
  createGateway: vi.fn(),
  allocate: vi.fn(async () => 'KHF-ORD-TEST'),
  release: vi.fn(async () => {}),
}));
vi.mock('@/lib/prisma', () => ({ prisma: { productInventory: { findMany: mocks.findMany }, $transaction: mocks.tx } }));
vi.mock('@/lib/auth', () => ({ checkRateLimitDistributed: async () => ({ allowed: true }), getClientIp: () => '127.0.0.1' }));
vi.mock('@/lib/customerAuth', () => ({ getCustomerSessionFromRequest: async () => null, createCustomerSession: vi.fn(), attachCustomerSessionCookie: vi.fn(), signOrderAccessToken: vi.fn(), attachOrderAccessCookie: vi.fn() }));
vi.mock('@/lib/distributedSecurity', () => ({ claimCheckoutIdempotencyKey: async () => true, releaseCheckoutIdempotencyKey: mocks.release }));
vi.mock('@/lib/agentSales', () => ({ referringAgent: async () => null, trackingCookie: 'test-ref' }));
vi.mock('@/lib/orderNumber', () => ({ allocateNextOrderNumber: mocks.allocate }));
vi.mock('@/lib/cashfree', () => ({ createCashfreeOrder: mocks.createGateway, getCashfreeConfig: () => ({ env: 'sandbox' }) }));
vi.mock('@/lib/shipping', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/shipping')>()), calculateShippingCharge: async () => ({ serviceable: true, shippingFee: 0, courierName: 'test', estimatedDays: '1 day' }) }));
import { POST } from '@/app/api/checkout/create-order/route';

const latest = [{ id: 'p1', stockStatus: 'IN_STOCK', retailPrices: { '250g': 250, '500g': 449, '1kg': 999 } }];
function request(expectedUnitPrice?: number) {
  return new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/create-order', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-idempotency-key': 'test-price-attempt' },
    body: JSON.stringify({ name: 'Test User', mobile: '9876543210', addressLine1: 'Test address', city: 'Bengaluru', state: 'Karnataka', pincode: '560038', items: [{ productId: 'p1', weightVariant: '1kg', quantity: 1, expectedUnitPrice }], paymentMethod: 'cashfree' }),
  });
}
describe('Checkout retail price acknowledgement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findMany.mockResolvedValue(latest);
    mocks.tx.mockImplementation(async cb => cb({ productInventory: { findMany: mocks.findMany } }));
  });
  it.each([849, undefined])('requires review of changed prices before creating any order, expected %s', async expected => {
    const response = await POST(request(expected));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ priceChanged: true });
    expect(mocks.tx).not.toHaveBeenCalled();
    expect(mocks.createGateway).not.toHaveBeenCalled();
    expect(mocks.release).toHaveBeenCalled();
  });
  it('rechecks prices inside the order transaction before creating a gateway order', async () => {
    mocks.findMany.mockResolvedValueOnce(latest).mockResolvedValueOnce([{ id: 'p1', stockStatus: 'IN_STOCK', retailPrices: { '250g': 250, '500g': 449, '1kg': 1050 } }]);
    const response = await POST(request(999));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ priceChanged: true });
    expect(mocks.createGateway).not.toHaveBeenCalled();
  });
});
