import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequestAsync } from '@/lib/auth';
import { hashRetailKey, newRetailKey, sameOrigin } from '@/lib/retailer-auth';
import { WHOLESALE_SKUS, canTransition, type RetailItem } from '@/lib/retailer-policy';
export const dynamic = 'force-dynamic';
const json = (v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:NextRequest) {
  if (!await getAdminSessionFromRequestAsync(req)) return json({error:'Unauthorized.'},401);
  try {
    const [shops, access, prices, requests] = await Promise.all([
      prisma.shop.findMany({where:{status:{notIn:['INACTIVE','CLOSED']}},select:{id:true,shopName:true,shopCode:true,area:true,city:true,outstandingAmount:true},orderBy:{shopName:'asc'}}),
      prisma.retailerAccess.findMany({select:{shopId:true,enabled:true,publicListing:true}}),
      prisma.wholesalePrice.findMany(), prisma.retailerRequest.findMany({orderBy:{createdAt:'desc'},take:200}),
    ]);
    return json({shops,access,products:WHOLESALE_SKUS.map(p=>({...p,price:prices.find(x=>x.sku===p.sku)??null})),requests});
  } catch { return json({error:'Retailer setup unavailable. Check database migration.'},503); }
}
export async function POST(req:NextRequest) {
  if (!sameOrigin(req)) return json({error:'Invalid origin.'},403);
  if (!await getAdminSessionFromRequestAsync(req)) return json({error:'Unauthorized.'},401);
  try {
    const b = await req.json();
    if (b.action==='price') {
      if (!WHOLESALE_SKUS.some(x=>x.sku===b.sku) || !Number.isSafeInteger(b.pricePaise) || b.pricePaise<1 || b.pricePaise>10_000_000 || !Number.isSafeInteger(b.minimumQty) || b.minimumQty<1 || b.minimumQty>1000 || typeof b.enabled!=='boolean') return json({error:'Invalid price or quantity.'},400);
      const data={pricePaise:b.pricePaise,minimumQty:b.minimumQty,enabled:b.enabled};
      await prisma.wholesalePrice.upsert({where:{sku:b.sku},create:{sku:b.sku,...data},update:data});
      return json({ok:true});
    }
    if (['issue','revoke','listing'].includes(b.action)) {
      if (typeof b.shopId!=='string') return json({error:'Select a shop.'},400);
      const shop=await prisma.shop.findUnique({where:{id:b.shopId}});
      if (!shop || ['INACTIVE','CLOSED'].includes(shop.status)) return json({error:'Shop unavailable.'},404);
      if (b.action==='issue') {
        const key=newRetailKey(); const secretHash=hashRetailKey(key);
        await prisma.retailerAccess.upsert({where:{shopId:shop.id},create:{shopId:shop.id,enabled:true,secretHash},update:{enabled:true,secretHash}});
        return json({ok:true,key});
      }
      if (b.action==='revoke') {
        await prisma.retailerAccess.updateMany({where:{shopId:shop.id},data:{enabled:false,secretHash:null}});
        return json({ok:true});
      }
      if (typeof b.publicListing!=='boolean') return json({error:'Invalid listing setting.'},400);
      await prisma.retailerAccess.upsert({where:{shopId:shop.id},create:{shopId:shop.id,publicListing:b.publicListing},update:{publicListing:b.publicListing}});
      return json({ok:true});
    }
    if (b.action==='status' && typeof b.id==='string' && typeof b.status==='string') {
      const outcome=await prisma.$transaction(async tx=>{
        const req=await tx.retailerRequest.findUnique({where:{id:b.id}});
        if (!req || !canTransition(req.status,b.status)) return false;
        // Compare-and-set: only one admin can complete a request.
        const changed=await tx.retailerRequest.updateMany({where:{id:req.id,status:req.status},data:{status:b.status}});
        if (!changed.count) return false;
        if (b.status==='DELIVERED') {
          const shop=await tx.shop.findUnique({where:{id:req.shopId}});
          if (!shop || ['INACTIVE','CLOSED'].includes(shop.status)) throw new Error('Shop unavailable');
          const items=req.items as unknown as RetailItem[];
          // Preserve the original field agent on onboarding orders, even if the shop is later reassigned.
          const source=await tx.shopActivity.findFirst({where:{shopId:shop.id,activityType:'ORDER_REQUESTED',metadata:{contains:req.id}},select:{metadata:true}});
          let original:{retailerRequestId?:string; salespersonId?:string|null; salespersonName?:string} | null=null;
          try { original=source?.metadata ? JSON.parse(source.metadata) : null; } catch {}
          const fromOnboarding=original?.retailerRequestId===req.id;
          const creditedAgent=fromOnboarding ? original?.salespersonId??null : shop.salespersonId;
          const creditedName=fromOnboarding ? original?.salespersonName : shop.salespersonSnapshotName;
          const total=req.totalPaise/100, kg=items.reduce((s,x)=>s+x.kg*x.quantity,0), now=new Date();
          const seq=await tx.shopSequence.upsert({where:{id:1},update:{lastSeq:{increment:1}},create:{id:1,lastSeq:1}});
          const order=await tx.shopOrder.create({data:{shopId:shop.id,orderNo:'ORD-'+now.getFullYear()+'-'+String(seq.lastSeq).padStart(6,'0'),orderDate:now,product:items.map(x=>x.quantity+'x '+x.name).join(', '),quantity:items.reduce((s,x)=>s+x.quantity,0),kg,orderValue:total,totalAmount:total,paymentMethod:shop.paymentMethod,paymentStatus:'PENDING',deliveryStatus:'DELIVERED',dueDate:shop.paymentMethod==='CREDIT'?shop.agreedPaymentDate:null,salespersonId:creditedAgent,salesExecutive:creditedName,notes:'Retail portal request '+req.id,items:{create:items.map(x=>({productName:x.name,quantity:x.quantity,unitPrice:x.pricePaise/100,totalPrice:x.pricePaise*x.quantity/100,kg:x.kg*x.quantity}))}}});
          const history=await tx.shopOrder.findMany({where:{shopId:shop.id},orderBy:{orderDate:'asc'},select:{orderDate:true}});
          const interval=history.length>1?Math.max(1,Math.round((history[history.length-1].orderDate.getTime()-history[0].orderDate.getTime())/86400000/(history.length-1))):null;
          const next=new Date(now.getTime()+(interval??shop.estimatedReorderCycleDays??30)*86400000);
          await tx.shop.update({where:{id:shop.id},data:{totalOrders:{increment:1},totalKgPurchased:{increment:kg},totalPurchaseValue:{increment:total},totalBilledAmount:{increment:total},outstandingAmount:{increment:total},firstOrderDate:shop.firstOrderDate??now,lastOrderDate:now,lastOrderQuantity:kg,nextReorderDate:next,actualAvgReorderIntervalDays:interval,status:'ORDER_CONFIRMED',responseStatus:'ORDER_CONFIRMED'}});
          await tx.shopReminder.create({data:{shopId:shop.id,reminderType:'REORDER_DUE_TODAY',dueDate:next,status:'PENDING',notes:'Retail partner order delivered'}});
          await tx.shopActivity.create({data:{shopId:shop.id,userName:'Admin',activityType:'ORDER_PLACED',description:'Retail portal order '+order.orderNo+' delivered; payment pending.'}});
          await tx.retailerRequest.update({where:{id:req.id},data:{ledgerOrderId:order.id}});
        }
        return true;
      });
      return outcome?json({ok:true}):json({error:'Order status changed or transition is not allowed.'},409);
    }
    return json({error:'Unknown action.'},400);
  } catch {return json({error:'Unable to save. Please try again.'},503);}
}
