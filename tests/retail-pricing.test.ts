import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { retailPriceCatalog, validateRetailPrices, priceAcknowledged, liveCartSubtotal } from '@/lib/retail-pricing';
import { merchantFeed, merchantOffers } from '@/lib/merchant-catalog';
import { issueShippingQuote, verifyShippingQuote } from '@/lib/shippingQuote';
import { validateDiscountOrReferralCode } from '@/lib/referral';

const db = vi.hoisted(() => {
  const productInventory = { findUnique: vi.fn(), findMany: vi.fn(), upsert: vi.fn() };
  const auditLog = { create: vi.fn() };
  return { productInventory, auditLog, $transaction: vi.fn(), getAdmin: vi.fn() };
});
vi.mock('@/lib/prisma', () => ({ prisma: db }));
vi.mock('@/lib/auth', () => ({ getAdminSessionFromRequest: db.getAdmin }));
import { PATCH } from '@/app/api/admin/products/route';
import { GET as inventoryGet } from '@/app/api/products/inventory/route';

const defaults = { '250g': 250, '500g': 449, '1kg': 849 };
const updated = { '250g': 299, '500g': 499, '1kg': 999 };
const rows = [{ id: 'p1', stockStatus: 'IN_STOCK', retailPrices: updated }];
const catalog = retailPriceCatalog(rows);
const items = [{ productId: 'p1', weightVariant: '1kg', quantity: 1 }];

describe('Live retail price catalogue', () => {
  it('keeps existing defaults and uses saved overrides without altering the static catalog', () => {
    expect(retailPriceCatalog([]).p1.prices).toEqual(defaults);
    expect(catalog.p1.prices).toEqual(updated);
    expect(catalog.p2.prices['500g']).toBe(699);
    expect(retailPriceCatalog([]).p1.prices).toEqual(defaults);
  });
  it.each([{}, { ...updated, '2kg': 100 }, { ...updated, '1kg': 0 }, { ...updated, '1kg': -1 }, { ...updated, '1kg': '999' }, { ...updated, '1kg': 99.5 }, { ...updated, '1kg': 100001 }])('rejects malformed or unsupported prices: %j', prices => {
    expect(validateRetailPrices('p1', prices)).toBeNull();
  });
  it('rejects a newly added pack or product and fails closed on malformed saved data', () => {
    expect(validateRetailPrices('p3', updated)).toBeNull();
    expect(validateRetailPrices('__proto__', updated)).toBeNull();
    expect(() => retailPriceCatalog([{ id: 'p1', retailPrices: {} }])).toThrow();
  });
  it('requires current price acknowledgement for changed prices, even from a legacy client', () => {
    expect(priceAcknowledged(catalog, 'p1', '1kg', 849)).toBe(false);
    expect(priceAcknowledged(catalog, 'p1', '1kg', undefined)).toBe(false);
    expect(priceAcknowledged(catalog, 'p1', '1kg', 999)).toBe(true);
    expect(priceAcknowledged(catalog, 'p2', '500g', undefined)).toBe(true);
    expect(liveCartSubtotal(catalog, items)).toBe(999);
  });
  it('uses the same live price in the Google Merchant feed and product offers', () => {
    const offers = merchantOffers(rows);
    expect(offers.find(item => item.id === 'p1-1kg')?.price).toBe(999);
    expect(merchantFeed(offers)).toContain('<g:price>999.00 INR</g:price>');
    expect(offers.find(item => item.id === 'p2-1kg')?.price).toBe(1199);
  });
  it('signs and verifies shipping only for the live cart subtotal', () => {
    vi.stubEnv('JWT_SECRET', 'test-secret-key-for-live-retail-price-quote');
    const result = { serviceable: true, shippingFee: 0, courierName: 'Local delivery', estimatedDays: '1-2 days' };
    try {
      const old = issueShippingQuote('560038', items, 849, result);
      const fresh = issueShippingQuote('560038', items, 999, result, undefined, catalog);
      expect(fresh).toBeTruthy();
      expect(verifyShippingQuote(fresh, '560038', items, 999, undefined, catalog)).toEqual(result);
      expect(verifyShippingQuote(old, '560038', items, 999, undefined, catalog)).toBeNull();
      expect(issueShippingQuote('560038', items, 849, result, undefined, catalog)).toBeUndefined();
    } finally { vi.unstubAllEnvs(); }
  });
  it('uses live eligible prices for the existing 5% coupon', async () => {
    const coupon = await validateDiscountOrReferralCode('KHF-OFF', 999, items, null, null, catalog);
    expect(coupon.valid).toBe(true);
    expect(coupon.calculatedDiscount).toBe(50);
  });
});

describe('Admin-only price publication', () => {
  const request = (prices: unknown = updated, expectedPrices: unknown = defaults) => new NextRequest('https://www.kamadhenuhoneyfarms.in/api/admin/products', {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'p1', prices, expectedPrices }),
  });
  beforeEach(() => {
    vi.clearAllMocks();
    db.getAdmin.mockReturnValue({ email: 'admin@example.test' });
    db.productInventory.findUnique.mockResolvedValue(null);
    db.productInventory.findMany.mockResolvedValue(rows);
    db.$transaction.mockImplementation(async (cb: any) => cb(db));
  });
  it('denies unauthenticated price writes and invalid inputs', async () => {
    db.getAdmin.mockReturnValueOnce(null);
    expect((await PATCH(request())).status).toBe(403);
    expect((await PATCH(request({ ...updated, '1kg': -1 }))).status).toBe(400);
    expect(db.productInventory.upsert).not.toHaveBeenCalled();
  });
  it('saves only retail prices, records an audit entry, and exposes prices in uncached public inventory', async () => {
    const res = await PATCH(request());
    expect(res.status).toBe(200);
    expect(db.productInventory.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'p1' }, update: { retailPrices: updated },
    }));
    expect(db.auditLog.create).toHaveBeenCalled();
    const publicRes = await inventoryGet();
    expect(publicRes.headers.get('cache-control')).toBe('no-store');
    expect((await publicRes.json()).inventory.p1.prices).toEqual(updated);
  });
  it('rejects stale admin price edits rather than overwriting another session', async () => {
    db.productInventory.findUnique.mockResolvedValue(rows[0]);
    const res = await PATCH(request());
    expect(res.status).toBe(409);
    expect((await res.json()).prices).toEqual(updated);
    expect(db.productInventory.upsert).not.toHaveBeenCalled();
  });
  it('returns unavailable instead of showing default prices if database reading fails', async () => {
    db.productInventory.findMany.mockRejectedValueOnce(new Error('database offline'));
    expect((await inventoryGet()).status).toBe(503);
  });
});
