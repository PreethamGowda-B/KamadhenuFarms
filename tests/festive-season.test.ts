import { afterEach, describe, expect, it, vi } from 'vitest';
import { FESTIVE_SEASON, isFestiveSeasonActive } from '@/lib/festive-season';
import { PRODUCTS } from '@/lib/products';
vi.mock('@/lib/prisma', () => ({ prisma: {} }));
import { validateDiscountOrReferralCode } from '@/lib/referral';

afterEach(() => vi.useRealTimers());

describe('Temporary festive offer', () => {
  const activeDate = new Date('2026-12-26T12:00:00+05:30');
  it('uses exclusive IST boundaries and expires automatically', () => {
    const start = Date.parse(FESTIVE_SEASON.startsAt);
    const end = Date.parse(FESTIVE_SEASON.endsAt);
    expect(isFestiveSeasonActive(start - 1)).toBe(false);
    expect(isFestiveSeasonActive(start)).toBe(true);
    expect(isFestiveSeasonActive(end - 1)).toBe(true);
    expect(isFestiveSeasonActive(end)).toBe(false);
  });
  it('gives 10% off all variants using existing whole-rupee checkout rounding', async () => {
    vi.useFakeTimers(); vi.setSystemTime(activeDate);
    for (const product of Object.values(PRODUCTS)) {
      for (const [size, price] of Object.entries(product.prices)) {
        const result = await validateDiscountOrReferralCode('FESTIVE10', price, [{id:product.id,size,qty:1}]);
        expect(result).toMatchObject({valid:true, calculatedDiscount:Math.round(price * .1), discountValue:10, source:'STATIC_COUPON'});
      }
    }
    const subtotal = 250 + 1199 + 749 + 1199;
    expect(await validateDiscountOrReferralCode('festive10', subtotal)).toMatchObject({valid:true, calculatedDiscount:Math.round(subtotal*.1)});
  });
  it('rejects expired offer and leaves the existing coupon unchanged', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date(FESTIVE_SEASON.endsAt));
    expect(await validateDiscountOrReferralCode('FESTIVE10', 849)).toMatchObject({valid:false,calculatedDiscount:0});
    expect(await validateDiscountOrReferralCode('KHF-OFF', 849,[{id:'p1',size:'1kg',qty:1}])).toMatchObject({valid:true,calculatedDiscount:42,discountValue:5});
  });
});
