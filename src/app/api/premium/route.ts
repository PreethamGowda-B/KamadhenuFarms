import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { getCustomerSessionFromRequest } from '@/lib/customerAuth';
import { getAdminSessionFromRequestAsync } from '@/lib/auth';
import { readMerchantOffers } from '@/lib/merchant-inventory';
import { clubProgress, DELIVERY_INTERVALS, normalizeBatchCode, validDate, validSelection } from '@/lib/premium-experience';
import { PRODUCTS } from '@/lib/products';
import { guideIntent, webAiEnabled } from '@/lib/kmd-web-guide';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
const error = (message: string, status: number) => reply({ success: false, message }, status);
const writesEnabled = () => process.env.VERCEL_ENV !== 'preview' || process.env.PREMIUM_PREVIEW_WRITES === 'true';
type Batch = { code: string; productId: string; origin: string; harvestedOn: string; packedOn: string; published: boolean };
type Plan = { id: string; offerId: string; quantity: number; intervalDays: number; nextDate: string; status: string };
const failure = () => error('This service is temporarily unavailable. Please try again later.', 503);

export async function GET(req: NextRequest) {
  try {
    const view = req.nextUrl.searchParams.get('view');
    if (view === 'stock') {
      const live = await readMerchantOffers();
      return reply({ success: true, available: live.filter(o => o.availability === 'in_stock' && !o.pendingPhotoReview).map(o => o.id) });
    }
    if (view === 'batch') {
      const code = normalizeBatchCode(req.nextUrl.searchParams.get('code'));
      if (!code) return error('Enter a valid batch code.', 400);
      const [batch] = await prisma.$queryRaw<Batch[]>`SELECT "code", "productId", "origin", "harvestedOn"::text, "packedOn"::text, "published" FROM "HoneyBatch" WHERE "code" = ${code} AND "published" = true`;
      return batch ? reply({ success: true, batch }) : error('No published record found for this batch code. Please check the label or contact the farm.', 404);
    }
    if (view === 'admin') {
      if (!await getAdminSessionFromRequestAsync(req)) return error('Administrator sign-in required.', 401);
      const [batches, plans] = await Promise.all([
        prisma.$queryRaw<Batch[]>`SELECT "code", "productId", "origin", "harvestedOn"::text, "packedOn"::text, "published" FROM "HoneyBatch" ORDER BY "createdAt" DESC LIMIT 100`,
        prisma.$queryRaw<(Plan & { customerName: string })[]>`SELECT p."id", p."offerId", p."quantity", p."intervalDays", p."nextDate"::text, p."status", c."name" AS "customerName" FROM "HoneyDeliveryPlan" p JOIN "Customer" c ON c."id" = p."customerId" WHERE p."status" <> 'CANCELLED' ORDER BY p."nextDate" LIMIT 100`,
      ]);
      return reply({ success: true, batches, plans, writesEnabled: writesEnabled() });
    }
    if (view !== 'account') return error('Unknown view.', 400);
    const customer = await getCustomerSessionFromRequest(req);
    if (!customer) return error('Sign in to view your Honey Club account.', 401);
    const [orders, rewards, referrals] = await Promise.all([
      prisma.order.findMany({ where: { customerId: customer.id, orderStatus: 'DELIVERED', paymentStatus: { in: ['PAID', 'FULLY_PAID'] } }, select: { subtotal: true, discount: true } }),
      prisma.referralReward.findMany({ where: { customerId: customer.id, isUsed: false, status: 'ACTIVE' }, select: { rewardCode: true, discountPercent: true, minPurchaseKg: true } }),
      prisma.referralOffer.findMany({ where: { referrerCustomerId: customer.id, isActive: true, startDate: { lte: new Date() }, OR: [{ expiryDate: null }, { expiryDate: { gt: new Date() } }] }, select: { code: true, discountPercent: true, minPurchaseKg: true, timesUsed: true, usageLimit: true } }),
    ]);
    let plans: Plan[] | null = null;
    try { plans = await prisma.$queryRaw<Plan[]>`SELECT "id", "offerId", "quantity", "intervalDays", "nextDate"::text, "status" FROM "HoneyDeliveryPlan" WHERE "customerId" = ${customer.id} AND "status" <> 'CANCELLED' ORDER BY "nextDate" LIMIT 36`; } catch { /* Additive migration may not yet be applied on preview. */ }
    return reply({ success: true, name: customer.name, progress: clubProgress(orders), rewards, referrals: referrals.filter(r => r.usageLimit === null || r.timesUsed < r.usageLimit).map(({code, discountPercent, minPurchaseKg}) => ({code, discountPercent, minPurchaseKg})), plans, writesEnabled: writesEnabled() });
  } catch (err) {
    // PostgreSQL undefined_table: distinguish missing additive migration from a generic outage.
    const e = err as { code?: string; meta?: { code?: string } };
    if (req.nextUrl.searchParams.get('view') === 'admin' && e?.code === 'P2010' && e.meta?.code === '42P01') {
      return error('Honey Experience tables are missing. Apply prisma/premium-experience.sql, then retry.', 503);
    }
    return failure();
  }
}

export async function POST(req: NextRequest) {
  // Same-origin JSON only. Session credentials are never accepted from request bodies.
  if (req.headers.get('origin') !== req.nextUrl.origin || !req.headers.get('content-type')?.startsWith('application/json')) return error('Invalid request origin or format.', 403);
  try {
    const length = Number(req.headers.get('content-length') || '0');
    if (length > 8000) return error('Request too large.', 413);
    const raw = await req.text();
    if (raw.length > 8000) return error('Request too large.', 413);
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) return error('Invalid request.', 400);
    if (body.action === 'guide-question') {
      const question = typeof body.question === 'string' ? body.question.trim() : '';
      if (!question || question.length > 180) return error('Enter a question up to 180 characters.', 400);
      // The optional model runs only for a signed-in customer who explicitly opts in.
      const permitted = body.allowAi === true && webAiEnabled() && !!await getCustomerSessionFromRequest(req);
      return reply({ success: true, ...await guideIntent(question, permitted) });
    }
    if (!writesEnabled()) return error('Preview is read-only. No customer or farm records were changed.', 403);
    if (body.action === 'batch-save' || body.action === 'batch-publish' || body.action === 'plan-activate') {
      if (!await getAdminSessionFromRequestAsync(req)) return error('Administrator sign-in required.', 401);
      if (body.action === 'plan-activate') {
        if (typeof body.id !== 'string' || !/^[a-f0-9-]{36}$/.test(body.id)) return error('Invalid plan.', 400);
        const count = await prisma.$executeRaw`UPDATE "HoneyDeliveryPlan" SET "status" = 'ACTIVE' WHERE "id" = ${body.id} AND "status" = 'REQUESTED'`;
        return count ? reply({ success: true }) : error('Plan not found or already updated.', 404);
      }
      const code = normalizeBatchCode(body.code);
      if (!code) return error('Invalid batch code.', 400);
      if (body.action === 'batch-publish') {
        if (typeof body.published !== 'boolean') return error('Invalid publication status.', 400);
        const count = await prisma.$executeRaw`UPDATE "HoneyBatch" SET "published" = ${body.published} WHERE "code" = ${code}`;
        return count ? reply({ success: true }) : error('Batch not found.', 404);
      }
      const origin = typeof body.origin === 'string' ? body.origin.trim() : '';
      if (typeof body.productId !== 'string' || !Object.prototype.hasOwnProperty.call(PRODUCTS, body.productId) || origin.length < 3 || origin.length > 160 || !validDate(body.harvestedOn) || !validDate(body.packedOn) || body.harvestedOn > body.packedOn || body.packedOn > new Date().toISOString().slice(0, 10)) return error('Check the product, farm origin and harvest/packing dates.', 400);
      const count = await prisma.$executeRaw`INSERT INTO "HoneyBatch" ("code","productId","origin","harvestedOn","packedOn") VALUES (${code},${body.productId},${origin},${body.harvestedOn}::date,${body.packedOn}::date) ON CONFLICT ("code") DO NOTHING`;
      return count ? reply({ success: true }) : error('That batch code already exists.', 409);
    }
    const customer = await getCustomerSessionFromRequest(req);
    if (!customer) return error('Sign in to manage delivery plans.', 401);
    if (body.action === 'plan-cancel') {
      if (typeof body.id !== 'string' || !/^[a-f0-9-]{36}$/.test(body.id)) return error('Invalid plan.', 400);
      const count = await prisma.$executeRaw`UPDATE "HoneyDeliveryPlan" SET "status" = 'CANCELLED' WHERE "id" = ${body.id} AND "customerId" = ${customer.id} AND "status" <> 'CANCELLED'`;
      return count ? reply({ success: true }) : error('Plan not found.', 404);
    }
    if (body.action !== 'plan-request') return error('Unknown action.', 400);
    const selection = validSelection(body.offerId, body.quantity);
    if (!selection || !DELIVERY_INTERVALS.some(days => days === body.intervalDays)) return error('Select a valid product, quantity and delivery interval.', 400);
    const live = await readMerchantOffers();
    if (!live.some(o => o.id === selection.offer.id && o.availability === 'in_stock' && !o.pendingPhotoReview)) return error('This product is currently unavailable.', 409);
    const nextDate = new Date(Date.now() + body.intervalDays * 86400000).toISOString().slice(0, 10);
    const count = await prisma.$executeRaw`INSERT INTO "HoneyDeliveryPlan" ("id","customerId","offerId","quantity","intervalDays","nextDate") VALUES (${randomUUID()},${customer.id},${selection.offer.id},${selection.quantity},${body.intervalDays},${nextDate}::date) ON CONFLICT DO NOTHING`;
    return count ? reply({ success: true }, 201) : error('You already have an open plan for this product.', 409);
  } catch (err) { if (err instanceof SyntaxError) return error('Invalid JSON.', 400); return failure(); }
}

