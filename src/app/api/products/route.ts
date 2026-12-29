import { NextResponse } from 'next/server';
import { readRetailPriceCatalog } from '@/lib/live-retail-pricing';
import { getAllActiveProducts } from '@/lib/products';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const catalog = await readRetailPriceCatalog();
    const products = getAllActiveProducts().map(p => ({ ...p, prices: catalog[p.id].prices }));
    return NextResponse.json({
      success: true,
      products,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error: any) {
    console.error('Fetch products error:', error);
    return NextResponse.json(
      { success: false, message: 'Failed to fetch products' },
      { status: 500 }
    );
  }
}
