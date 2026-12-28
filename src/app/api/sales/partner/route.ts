import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSalesSessionFromRequest } from '@/lib/salesAuth';
import { sameOrigin } from '@/lib/retailer-auth';
import { readSales } from '@/lib/agentSales';
import { readWholesaleCatalog } from '@/lib/wholesale-catalog';
import { quoteFirstOrder } from '@/lib/retailer-policy';
import { checkRateLimitDistributed } from '@/lib/auth';

const reply = (data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const deny = ()=>reply({message:'Sign in as an active agent.'},401);

export async function GET(req:NextRequest){
  const session=await getSalesSessionFromRequest(req);
  if (!session) return deny();
  const salespersonId=session.id;
  try{
    const [summary,shops,catalog,requests,collections]=await Promise.all([
      readSales(salespersonId),
      prisma.shop.findMany({where:{salespersonId},orderBy:{shopName:'asc'},select:{id:true,shopName:true,shopCode:true,city:true}}),
      readWholesaleCatalog().catch(()=>null),
      prisma.retailerRequest.findMany({where:{shop:{salespersonId},ledgerOrderId:null},
        orderBy:{createdAt:'desc'},take:50,select:{id:true,totalPaise:true,status:true,shop:{select:{shopName:true}}}}),
      prisma.shopOrder.findMany({where:{shop:{salespersonId},deliveryStatus:'DELIVERED',paymentStatus:{in:['PENDING','PARTIAL','OVERDUE']}},
        select:{id:true,orderNo:true,shopId:true,totalAmount:true,shop:{select:{shopName:true}},payments:{select:{amount:true}}}})
    ]);
    return reply({summary,shops,catalog,requests,collections:collections.map(o=>({
      id:o.id,number:o.orderNo,shopId:o.shopId,name:o.shop.shopName,
      due:Math.round(o.totalAmount*100)-o.payments.reduce((n,p)=>n+Math.round(p.amount*100),0)
    })).filter(o=>o.due>0)});
  }catch{return reply({message:'Sales data is unavailable. Please refresh.'},503);}
}

export async function POST(req:NextRequest){
  const session=await getSalesSessionFromRequest(req);
  if (!session || !sameOrigin(req)) return deny();
  const b=await req.json().catch(()=>null);
  if (!b?.shopId || typeof b.shopId!=='string' || !/^[0-9a-f-]{36}$/.test(b.requestId||'')) return reply({message:'Choose a shop.'},400);
  if (!(await checkRateLimitDistributed('agent-order:'+session.id,40,60000)).allowed) return reply({message:'Please wait before retrying.'},429);
  try{
    return await prisma.$transaction(async tx=>{
      const shop = await tx.shop.findFirst({where:{id:b.shopId,salespersonId:session.id},select:{id:true}});
      if (!shop) return deny();
      const existing=await tx.retailerRequest.findFirst({where:{id:b.requestId,shopId:shop.id}});
      if (existing) return reply({success:true});
      const catalog=await readWholesaleCatalog(tx);
      let quote;
      try { quote=quoteFirstOrder(b.items,catalog); }
      catch {return reply({message:'Check minimum quantities, availability and latest prices.'},409);}
      const order=await tx.retailerRequest.create({data:{id:b.requestId,shopId:shop.id,items:quote.items,
        totalPaise:quote.totalPaise,status:'REQUESTED',notes:'Requested by '+session.fullName}});
      await tx.shopActivity.create({data:{shopId:shop.id,userId:session.id,userName:session.fullName,
        activityType:'ORDER_REQUESTED',description:'Sales partner order awaiting owner confirmation.',
        metadata:JSON.stringify({retailerRequestId:order.id,salespersonId:session.id,salespersonName:session.fullName})}});
      return reply({success:true});
    },{isolationLevel:'Serializable'});
  } catch {return reply({message:'Unable to confirm the request. Refresh before retrying.'},409);}
}
