import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashRetailKey, retailerIdentity, sameOrigin, sessionToken, setRetailSession } from '@/lib/retailer-auth';
import { checkRateLimitDistributed, getClientIp } from '@/lib/auth';
import { WHOLESALE_SKUS, quoteRetailOrder } from '@/lib/retailer-policy';
export const dynamic = 'force-dynamic';
const json = (v: unknown, status = 200) => NextResponse.json(v, {status, headers:{'Cache-Control':'private, no-store'}});
async function catalog() {
  const [prices, inventory] = await Promise.all([prisma.wholesalePrice.findMany({where:{enabled:true}}), prisma.productInventory.findMany()]);
  return WHOLESALE_SKUS.flatMap(p => {
    const price = prices.find(x => x.sku === p.sku);
    const state = inventory.find(x => x.id === p.productId);
    return price ? [{...p, pricePaise:price.pricePaise, minimumQty:price.minimumQty, available: !state || state.stockStatus === 'IN_STOCK'}] : [];
  });
}
export async function GET(req: NextRequest) {
  try {
    const shop = await retailerIdentity(req);
    if (!shop) return json({error:'Please sign in.'},401);
    const [products, requests, orders] = await Promise.all([
      catalog(), prisma.retailerRequest.findMany({where:{shopId:shop.id},orderBy:{createdAt:'desc'},take:100}),
      prisma.shopOrder.findMany({where:{shopId:shop.id},orderBy:{orderDate:'desc'},take:30,select:{orderNo:true,totalAmount:true,paymentStatus:true,deliveryStatus:true,orderDate:true,product:true}}),
    ]);
    return json({shop:{name:shop.shopName,code:shop.shopCode,area:shop.area,outstanding:shop.outstandingAmount,creditLimit:shop.creditLimit??0,nextReorder:shop.nextReorderDate},products,requests,orders});
  } catch { return json({error:'Retail portal is temporarily unavailable.'},503); }
}
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({error:'Invalid origin.'},403);
  try {
    const body = await req.json();
    if (body.action === 'logout') return setRetailSession(json({ok:true}), '');
    if (body.action === 'login') {
      const rate = await checkRateLimitDistributed('retail-login:' + getClientIp(req), 12, 15*60*1000);
      if (!rate.allowed) return json({error:'Too many attempts. Try again later.'},429);
      const key = typeof body.key === 'string' ? body.key.trim() : '';
      if (!/^[A-Za-z0-9_-]{43}$/.test(key)) return json({error:'Invalid access key.'},401);
      const access = await prisma.retailerAccess.findUnique({where:{secretHash:hashRetailKey(key)}});
      const shop = access?.enabled ? await prisma.shop.findUnique({where:{id:access.shopId}}) : null;
      if (!access?.secretHash || !shop || ['INACTIVE','CLOSED'].includes(shop.status)) return json({error:'Invalid or disabled access key.'},401);
      return setRetailSession(json({ok:true}),sessionToken(shop.id,access.secretHash));
    }
    if (body.action !== 'request') return json({error:'Invalid action.'},400);
    const shop = await retailerIdentity(req);
    if (!shop) return json({error:'Please sign in.'},401);
    const rate = await checkRateLimitDistributed('retail-order:' + shop.id, 12, 60*60*1000);
    if (!rate.allowed) return json({error:'Too many requests. Try again later.'},429);
    const products = await catalog();
    let quote;
    try {
      quote = quoteRetailOrder(body.items, products.map(x=>({...x,enabled:true})), new Set(products.filter(x=>x.available).map(x=>x.sku)));
    } catch(e) { return json({error:e instanceof Error ? e.message : 'Invalid order.'},400); }
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0,500) : '';
    const order = await prisma.retailerRequest.create({data:{shopId:shop.id,...quote,notes}});
    return json({ok:true,id:order.id},201);
  } catch { return json({error:'Unable to complete the request. Please try again.'},503); }
}
