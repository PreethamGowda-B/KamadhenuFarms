import { NextRequest, NextResponse } from 'next/server';
import { calculateShippingCharge } from '@/lib/shipping';
import { readRetailPriceCatalog } from '@/lib/live-retail-pricing';
import { liveCartSubtotal } from '@/lib/retail-pricing';
import { issueShippingQuote } from '@/lib/shippingQuote';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { pincode, items } = body;

    if (!pincode || typeof pincode !== 'string') {
      return NextResponse.json(
        { success: false, message: 'Please provide a valid 6-digit delivery pincode' },
        { status: 400 }
      );
    }

    const itemsList = (Array.isArray(items) && items.length > 0)
      ? items
      : [{ productId: 'p1', weightVariant: '500g', quantity: 1 }];

    const catalog = await readRetailPriceCatalog();
    const numericSubtotal = liveCartSubtotal(catalog, itemsList);
    if (numericSubtotal === null) return NextResponse.json({ success: false, message: 'Invalid cart for shipping.' }, { status: 400 });
    const result = await calculateShippingCharge(pincode, itemsList, numericSubtotal);

    if (!result.serviceable) {
      return NextResponse.json({
        success: false,
        serviceable: false,
        message: result.error || 'Delivery is currently not available for this pincode',
      });
    }

    const prefix2 = pincode.trim().substring(0, 2);
    const isKarnataka = ['56', '57', '58', '59'].includes(prefix2);
    const isFree = result.shippingFee === 0;

    return NextResponse.json({
      success: true,
      serviceable: true,
      shippingFee: result.shippingFee,
      shippingQuote: issueShippingQuote(pincode.trim(), itemsList, numericSubtotal, result, undefined, catalog),
      isFreeDelivery: isFree,
      isKarnataka: isKarnataka,
      courierName: result.courierName,
      estimatedDays: result.estimatedDays,
    });
  } catch (error: any) {
    console.error('Shipping calculation error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to calculate shipping rate' },
      { status: 500 }
    );
  }
}
