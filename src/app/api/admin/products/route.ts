import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequest } from '@/lib/auth';
import { PRODUCTS } from '@/lib/products';
import { retailPriceCatalog, sameRetailPrices, validateRetailPrices } from '@/lib/retail-pricing';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const dbItems = await prisma.productInventory.findMany({
      orderBy: { id: 'asc' },
    });

    const catalog = retailPriceCatalog(dbItems);
    const dbMap = new Map(dbItems.map((item) => [item.id, item]));

    // Combine static product details with live database inventory records
    const productList = Object.keys(PRODUCTS).map((id) => {
      const p = PRODUCTS[id];
      const dbRecord = dbMap.get(id);

      return {
        id,
        name: p.name,
        subtitle: p.subtitle || '',
        category: p.category,
        baseDesc: p.baseDesc,
        prices: catalog[id].prices,
        image: p.image,
        images: p.images,
        stockStatus: dbRecord?.stockStatus || 'IN_STOCK',
        restockDays: dbRecord?.restockDays ?? 3,
        restockNote: dbRecord?.restockNote || 'Stock will be restocked within 3 days',
        badgeText: dbRecord?.badgeText || (p.category === 'raw' ? 'Organic' : 'Deluxe'),
        canPreorder: dbRecord?.canPreorder ?? false,
        updatedAt: dbRecord?.updatedAt || new Date(),
      };
    });

    return NextResponse.json({
      success: true,
      products: productList,
    });
  } catch (error: any) {
    console.error('Admin products GET error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to fetch admin products' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = getAdminSessionFromRequest(req);
    if (!admin) {
      return NextResponse.json(
        { success: false, message: '403 Unauthorized: Admin session required' },
        { status: 403 }
      );
    }

    const body = await req.json();

    // Support single product update or batch update
    const itemsToUpdate: Array<{
      id: string;
      stockStatus: string;
      restockDays?: number;
      restockNote?: string;
      badgeText?: string;
      canPreorder?: boolean;
    }> = Array.isArray(body.products) ? body.products : [body];

    if (!itemsToUpdate.length || itemsToUpdate.length > Object.keys(PRODUCTS).length || itemsToUpdate.some(item => !item || !Object.prototype.hasOwnProperty.call(PRODUCTS, item.id))) {
      return NextResponse.json(
        { success: false, message: 'Invalid payload: product id is required' },
        { status: 400 }
      );
    }

    const results = await Promise.all(
      itemsToUpdate.map(async (item) => {
        const validStatuses = ['IN_STOCK', 'OUT_OF_STOCK', 'RESTOCKING_SOON'];
        const stockStatus = validStatuses.includes(item.stockStatus) ? item.stockStatus : 'IN_STOCK';
        const restockDays = Number(item.restockDays) || 3;
        const restockNote = (item.restockNote || `Stock will be restocked within ${restockDays} days`).trim();
        const badgeText = (item.badgeText || (stockStatus === 'RESTOCKING_SOON' ? `Restocking in ${restockDays} days` : 'In Stock')).trim();
        const canPreorder = Boolean(item.canPreorder);

        const productName = PRODUCTS[item.id]?.name || item.id;

        return prisma.productInventory.upsert({
          where: { id: item.id },
          update: {
            name: productName,
            stockStatus,
            restockDays,
            restockNote,
            badgeText,
            canPreorder,
          },
          create: {
            id: item.id,
            name: productName,
            stockStatus,
            restockDays,
            restockNote,
            badgeText,
            canPreorder,
          },
        });
      })
    );

    return NextResponse.json({
      success: true,
      message: 'Product stock status updated in real-time',
      updated: results,
    });
  } catch (error: any) {
    console.error('Admin products POST error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to update product stock' },
      { status: 500 }
    );
  }
}

/** Prices are a separate explicit admin action; stock edits never replace them. */
export async function PATCH(req: NextRequest) {
  const admin = getAdminSessionFromRequest(req);
  if (!admin) return NextResponse.json({ success: false, message: 'Administrator access required.' }, { status: 403 });
  try {
    const body = await req.json();
    const id = typeof body?.id === 'string' ? body.id : '';
    const prices = validateRetailPrices(id, body?.prices);
    const expected = validateRetailPrices(id, body?.expectedPrices);
    if (!prices || !expected) return NextResponse.json({ success: false, message: 'Enter valid whole-rupee prices (₹1–₹100,000) for every existing size.' }, { status: 400 });
    const result = await prisma.$transaction(async tx => {
      const row = await tx.productInventory.findUnique({ where: { id } });
      const current = retailPriceCatalog(row ? [row] : [])[id].prices;
      if (!sameRetailPrices(current, expected)) return { conflict: true as const, prices: current };
      if (!sameRetailPrices(current, prices)) {
        await tx.productInventory.upsert({
          where: { id }, update: { retailPrices: prices }, create: { id, name: PRODUCTS[id].name, retailPrices: prices },
        });
        await tx.auditLog.create({ data: { adminEmail: admin.email, action: 'RETAIL_PRICE_UPDATED', details: JSON.stringify({ productId: id, previous: current, prices }) } });
      }
      return { conflict: false as const, prices };
    }, { isolationLevel: 'Serializable' });
    return NextResponse.json({ success: !result.conflict, prices: result.prices, message: result.conflict ? 'Prices changed in another session. Review the latest prices before saving.' : 'Retail prices published.' }, { status: result.conflict ? 409 : 200, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if ((error as {code?: string})?.code === 'P2034') return NextResponse.json({ success: false, message: 'Another update is in progress. Refresh before saving again.' }, { status: 409 });
    console.error('Retail pricing update failed:', error);
    return NextResponse.json({ success: false, message: 'Could not save prices. No changes were published.' }, { status: 500 });
  }
}
