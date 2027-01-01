import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { prismaMock } = vi.hoisted(() => ({
  prismaMock: {
    productInventory: { findMany: vi.fn().mockResolvedValue([]) },
    referralOffer: {
      findUnique: vi.fn(),
    },
    referralReward: {
      findUnique: vi.fn(),
    },
  },
}));

vi.mock('@/lib/prisma', () => ({
  prisma: prismaMock,
}));

import { PRODUCTS, AUTHORITATIVE_PRICES } from '@/lib/products';
import {
  STATIC_VALID_COUPONS,
  calculateEligibleSubtotal,
  validateDiscountOrReferralCode,
} from '@/lib/referral';
import { POST as validateReferralPost } from '@/app/api/referrals/validate/route';

describe('Secret Honey Treasure (KHF-OFF) Promotion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.referralOffer.findUnique.mockResolvedValue(null);
    prismaMock.referralReward.findUnique.mockResolvedValue(null);
  });

  it('preserves approved product names, sizes, and prices with p4 named Honey Cake', () => {
    expect(PRODUCTS.p1.name).toBe('Pure Raw Honey');
    expect(PRODUCTS.p1.prices).toEqual({ '250g': 250, '500g': 449, '1kg': 849 });

    expect(PRODUCTS.p2.name).toBe('Dry Fruits Honey');
    expect(PRODUCTS.p2.prices).toEqual({ '250g': 449, '500g': 699, '1kg': 1199 });

    expect(PRODUCTS.p3.name).toBe('Bee-Crafted Honey Comb Jar');
    expect(PRODUCTS.p3.prices).toEqual({ '500g': 749 });
    expect(PRODUCTS.p3.prices['250g']).toBeUndefined();

    expect(PRODUCTS.p4.name).toBe('Honey Cake');
    expect(AUTHORITATIVE_PRICES.p4.name).toBe('Honey Cake');
    expect(PRODUCTS.p4.prices).toEqual({ '500g': 1199 });
    expect(PRODUCTS.p4.prices['250g']).toBeUndefined();
  });

  it('configures KHF-OFF as 5% OFF restricted strictly to p1 and p2 with 1kg minimum', () => {
    expect(STATIC_VALID_COUPONS['KHF-OFF']).toEqual({
      type: 'percent',
      value: 5,
      eligibleProductIds: ['p1', 'p2'],
      minEligibleKg: 1,
    });
  });

  it('rejects KHF-OFF when eligible honey weight is below 1kg (e.g., single 500g jar)', async () => {
    const p1HalfKg = await validateDiscountOrReferralCode('KHF-OFF', 449, [
      { productId: 'p1', weightVariant: '500g', quantity: 1 },
    ]);
    expect(p1HalfKg.valid).toBe(false);
    expect(p1HalfKg.calculatedDiscount).toBe(0);
    expect(p1HalfKg.message).toContain('minimum purchase of 1 kg');
  });

  it('applies 5% OFF accurately for p1 (Pure Raw Honey) and p2 (Dry Fruits Honey) at >= 1kg', async () => {
    const p1Res = await validateDiscountOrReferralCode('khf-off', 849, [
      { productId: 'p1', weightVariant: '1kg', quantity: 1 },
    ]);
    expect(p1Res.valid).toBe(true);
    expect(p1Res.code).toBe('KHF-OFF');
    expect(p1Res.eligibleSubtotal).toBe(849);
    expect(p1Res.calculatedDiscount).toBe(42); // Math.round(849 * 0.05)

    const p2Res = await validateDiscountOrReferralCode('KHF-OFF', 1199, [
      { productId: 'p2', weightVariant: '1kg', quantity: 1 },
    ]);
    expect(p2Res.valid).toBe(true);
    expect(p2Res.eligibleSubtotal).toBe(1199);
    expect(p2Res.calculatedDiscount).toBe(60); // Math.round(1199 * 0.05)

    const bothRes = await validateDiscountOrReferralCode('KHF-OFF', 1148, [
      { productId: 'p1', weightVariant: '500g', quantity: 1 },
      { productId: 'p2', weightVariant: '500g', quantity: 1 },
    ]);
    expect(bothRes.valid).toBe(true);
    expect(bothRes.eligibleSubtotal).toBe(1148);
    expect(bothRes.calculatedDiscount).toBe(57); // Math.round(1148 * 0.05)
  });

  it('rejects KHF-OFF when cart contains only excluded products (p3 and/or p4)', async () => {
    const p3Only = await validateDiscountOrReferralCode('KHF-OFF', 749, [
      { productId: 'p3', weightVariant: '500g', quantity: 1 },
    ]);
    expect(p3Only.valid).toBe(false);
    expect(p3Only.calculatedDiscount).toBe(0);
    expect(p3Only.eligibleSubtotal).toBe(0);
    expect(p3Only.message).toContain('Pure Raw Honey');
    expect(p3Only.message).toContain('Dry Fruits Honey');

    const p4Only = await validateDiscountOrReferralCode('KHF-OFF', 1199, [
      { productId: 'p4', weightVariant: '500g', quantity: 1 },
    ]);
    expect(p4Only.valid).toBe(false);
    expect(p4Only.calculatedDiscount).toBe(0);
    expect(p4Only.message).toContain('Honey Cake');

    const p3AndP4 = await validateDiscountOrReferralCode('KHF-OFF', 1948, [
      { productId: 'p3', weightVariant: '500g', quantity: 1 },
      { productId: 'p4', weightVariant: '500g', quantity: 1 },
    ]);
    expect(p3AndP4.valid).toBe(false);
    expect(p3AndP4.calculatedDiscount).toBe(0);
  });

  it('calculates 5% discount ONLY on p1 and p2 subtotal in mixed carts when eligible >= 1kg', async () => {
    const mixedUnderMin = await validateDiscountOrReferralCode('KHF-OFF', 1648, [
      { productId: 'p1', weightVariant: '500g', quantity: 1 }, // 449 (0.5kg)
      { productId: 'p4', weightVariant: '500g', quantity: 1 }, // 1199 (excluded, doesn't count toward 1kg)
    ]);
    expect(mixedUnderMin.valid).toBe(false);
    expect(mixedUnderMin.calculatedDiscount).toBe(0);

    const mixedRes = await validateDiscountOrReferralCode('KHF-OFF', 2797, [
      { productId: 'p1', weightVariant: '1kg', quantity: 1 },  // 849 (eligible, 1kg)
      { productId: 'p3', weightVariant: '500g', quantity: 1 }, // 749 (excluded)
      { productId: 'p4', weightVariant: '500g', quantity: 1 }, // 1199 (excluded)
    ]);

    expect(mixedRes.valid).toBe(true);
    expect(mixedRes.eligibleSubtotal).toBe(849);
    expect(mixedRes.calculatedDiscount).toBe(42); // 5% of 849 only, NOT 5% of 2797
    expect(mixedRes.message).toContain('Pure Raw Honey & Dry Fruits Honey items only');
  });

  it('uses authoritative server prices rather than tampered client unitPrice', () => {
    const eligible = calculateEligibleSubtotal(
      [
        { productId: 'p1', weightVariant: '500g', quantity: 1, unitPrice: 99999 },
        { productId: 'p4', weightVariant: '500g', quantity: 2, unitPrice: 99999 },
      ],
      ['p1', 'p2']
    );
    expect(eligible).toBe(449);
  });

  it('rejects unknown coupon codes cleanly', async () => {
    const invalidRes = await validateDiscountOrReferralCode('INVALID-CODE', 1000, [
      { productId: 'p1', weightVariant: '1kg', quantity: 1 },
    ]);
    expect(invalidRes.valid).toBe(false);
    expect(invalidRes.calculatedDiscount).toBe(0);
  });

  it('enforces two-product and 1kg eligibility via POST /api/referrals/validate', async () => {
    const reqMixed = new NextRequest('http://localhost/api/referrals/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'KHF-OFF',
        subtotal: 2398,
        items: [
          { productId: 'p2', weightVariant: '1kg', quantity: 1 },  // 1199
          { productId: 'p4', weightVariant: '500g', quantity: 1 }, // 1199
        ],
      }),
    });
    const resMixed = await validateReferralPost(reqMixed);
    const dataMixed = await resMixed.json();
    expect(resMixed.status).toBe(200);
    expect(dataMixed.valid).toBe(true);
    expect(dataMixed.eligibleSubtotal).toBe(1199);
    expect(dataMixed.calculatedDiscount).toBe(60); // Math.round(1199 * 0.05)

    const reqExcluded = new NextRequest('http://localhost/api/referrals/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: 'KHF-OFF',
        subtotal: 1199,
        items: [{ productId: 'p4', weightVariant: '500g', quantity: 1 }],
      }),
    });
    const resExcluded = await validateReferralPost(reqExcluded);
    const dataExcluded = await resExcluded.json();
    expect(resExcluded.status).toBe(200);
    expect(dataExcluded.valid).toBe(false);
    expect(dataExcluded.calculatedDiscount).toBe(0);
  });
});
