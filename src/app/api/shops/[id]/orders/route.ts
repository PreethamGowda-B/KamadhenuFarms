import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSalesSessionFromRequest } from '@/lib/salesAuth';
import { getAdminSessionFromRequestAsync } from '@/lib/auth';
import { sameOrigin } from '@/lib/retailer-auth';
import { readWholesaleCatalog } from '@/lib/wholesale-catalog';
import { quoteFirstOrder, type RetailItem } from '@/lib/retailer-policy';

const reply = (data: object, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function matchesOriginal(items: unknown, original: RetailItem[]) {
  if (!Array.isArray(items) || !Array.isArray(original) || items.length !== original.length) return false;
  const seen = new Set<string>();
  return items.every(line => {
    if (!line || typeof line.sku !== 'string' || seen.has(line.sku)) return false;
    seen.add(line.sku);
    return original.some(x => x.sku === line.sku && x.quantity === line.quantity &&
      x.pricePaise === line.expectedPricePaise);
  });
}

// Both administrator CRM order entry points now create a quote-backed request.
// Only the existing Retail Partners owner-controlled delivery transition creates a sale.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await getAdminSessionFromRequestAsync(req);
    if (!admin) {
      const sales = await getSalesSessionFromRequest(req);
      return sales
        ? reply({ success: false, message: 'Submit an order request through the sales portal.' }, 403)
        : reply({ success: false, message: 'Administrator sign-in required.' }, 401);
    }
    if (!sameOrigin(req)) return reply({ success: false, message: 'Invalid request origin.' }, 403);
    const { id } = await params;
    const body = await req.json().catch(() => null);
    if (typeof body?.requestId !== 'string' || !uuid.test(body.requestId) || !Array.isArray(body.items)) {
      return reply({ success: false, message: 'Refresh this page and select products from the wholesale catalogue.' }, 400);
    }
    // Reject outdated/manual financial payloads instead of suggesting they were recorded.
    if (['paymentStatus','paymentMethod','deliveryStatus','orderDate','dueDate','salespersonId','orderValue','totalAmount']
      .some(key => key in body)) {
      return reply({ success: false, message: 'Record delivery and actual payment separately in Retail Partners and Shop CRM.' }, 400);
    }
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : '';
    return await prisma.$transaction(async tx => {
      const shop = await tx.shop.findUnique({ where: { id }, select: {
        id: true, status: true, salespersonId: true, salespersonSnapshotName: true,
      } });
      if (!shop || ['INACTIVE','CLOSED'].includes(shop.status)) {
        return reply({ success: false, message: 'Shop is unavailable.' }, 404);
      }
      const existing = await tx.retailerRequest.findUnique({ where: { id: body.requestId } });
      if (existing) {
        // Retry the exact request, never reveal another shop's record or reuse an ID for different items.
        if (existing.shopId !== id || !matchesOriginal(body.items, existing.items as unknown as RetailItem[])) {
          return reply({ success: false, message: 'Request already exists with different details. Review Retail Partners before retrying.' }, 409);
        }
        return reply({ success: true, requestId: existing.id, totalPaise: existing.totalPaise, status: existing.status, replayed: true });
      }
      const catalog = await readWholesaleCatalog(tx);
      let quote;
      try { quote = quoteFirstOrder(body.items, catalog); }
      catch { return reply({ success: false, message: 'Check the current prices, stock and minimum quantities. Refresh the catalogue.' }, 409); }
      const request = await tx.retailerRequest.create({ data: {
        id: body.requestId, shopId: shop.id, items: quote.items, totalPaise: quote.totalPaise,
        status: 'REQUESTED', notes: notes || 'Repeat order requested by administrator',
      } });
      // Credit the shop's original assigned executive, never an untrusted client-supplied identity.
      await tx.shopActivity.create({ data: {
        shopId: shop.id, userId: 'ADMIN', userName: 'Admin', activityType: 'ORDER_REQUESTED',
        description: 'Repeat wholesale order awaiting owner confirmation.',
        metadata: JSON.stringify({ retailerRequestId: request.id, salespersonId: shop.salespersonId,
          salespersonName: shop.salespersonSnapshotName || 'Admin' }),
      } });
      return reply({ success: true, requestId: request.id, totalPaise: quote.totalPaise, status: 'REQUESTED' }, 201);
    }, { isolationLevel: 'Serializable' });
  } catch (error: any) {
    if (error?.code === 'P2034' || error?.code === 'P2002') {
      return reply({ success: false, message: 'Request was updated concurrently. Retry this same request or review Retail Partners.' }, 409);
    }
    console.error('Wholesale repeat-order request failed:', error?.code || 'unavailable');
    return reply({ success: false, message: 'Unable to confirm the request. Retry the same request or check Retail Partners.' }, 503);
  }
}
