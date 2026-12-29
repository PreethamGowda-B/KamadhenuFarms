import { NextRequest, NextResponse } from 'next/server';
import { readRetailPriceCatalog } from '@/lib/live-retail-pricing';
import { liveCartSubtotal } from '@/lib/retail-pricing';
import { validateDiscountOrReferralCode } from '@/lib/referral';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { code, items = [], customerMobile = null } = body;
    const catalog = await readRetailPriceCatalog();
    const subtotal = Array.isArray(items) && items.length === 0 ? 0 : liveCartSubtotal(catalog, items);
    if (subtotal === null) return NextResponse.json({ success: false, valid: false, message: 'Invalid cart.' }, { status: 400 });

    const result = await validateDiscountOrReferralCode(
      code,
      subtotal,
      items,
      customerMobile,
      null,
      catalog
    );

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error: any) {
    console.error('Referral validation API error:', error);
    return NextResponse.json(
      {
        success: false,
        valid: false,
        message: 'Error validating referral code',
      },
      { status: 500 }
    );
  }
}
