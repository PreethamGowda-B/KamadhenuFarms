import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequestAsync } from '@/lib/auth';
import { sameOrigin } from '@/lib/retailer-auth';
import { accessFields, readSales } from '@/lib/agentSales';
import { eligible, fieldAuthorizationStatus, authorizationStatus } from '@/lib/agentPolicy';

const reply = (data:object,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const deny = ()=>reply({message:'Administrator access required.'},403);
const id = z.string().min(1).max(100);
const rate = z.number().int().min(0).max(1000000);
const target = z.number().min(0).max(100000);
const command = z.discriminatedUnion('action',[
  z.object({action:z.literal('configure'),agentId:id,enabled:z.boolean(),territory:z.string().trim().max(140),
    dailyKg:target,monthlyKg:target,fieldPaise:rate,onlinePaise:rate}),
  z.object({action:z.literal('approve'),agentId:id,key:id,amount:z.number().int().positive().max(2147483647)}),
  z.object({action:z.literal('paid'),agentId:id,key:id,amount:z.number().int().positive(),reference:z.string().trim().min(1).max(100)})
]);

export async function GET(req:NextRequest){
  if (!await getAdminSessionFromRequestAsync(req)) return deny();
  try {
    const agentId = req.nextUrl.searchParams.get('agentId');
    if (agentId) return reply({summary:await readSales(agentId)});
    const list = await prisma.application.findMany({
      where:{OR:[{status:{in:['HIRED','SELECTED']}},{salesPortal:{isNot:null}}]},
      orderBy:{fullName:'asc'},select:{...accessFields,id:true,fullName:true,applicationNo:true,email:true,workingTerritory:true,
        preferredSalesArea:true,salesPortal:{select:{enabled:true,dailyKg:true,monthlyKg:true,
          rates:{orderBy:{startsAt:'desc'},take:1,select:{fieldPaise:true,onlinePaise:true}}}}}});
    return reply({agents:list.map(a=>({id:a.id,name:a.fullName,number:a.applicationNo,email:a.email,
      territory:a.workingTerritory||a.preferredSalesArea,eligible:eligible(a) && z.email().safeParse(a.email).success,
      hiringStatus:a.status, authorization:fieldAuthorizationStatus(a), accessBlocker:authorizationStatus(a),
      emailValid:z.email().safeParse(a.email).success, validFrom:a.authValidFrom, validUntil:a.authValidUntil,
      enabled:a.salesPortal?.enabled??false, dailyKg:a.salesPortal?.dailyKg??0, monthlyKg:a.salesPortal?.monthlyKg??0,
      fieldPaise:a.salesPortal?.rates[0]?.fieldPaise??0, onlinePaise:a.salesPortal?.rates[0]?.onlinePaise??0}))});
  } catch { return reply({message:'Sales accounts are unavailable. Check the portal database setup.'},503); }
}

export async function POST(req:NextRequest){
  const admin = await getAdminSessionFromRequestAsync(req);
  if (!admin || !sameOrigin(req)) return deny();
  const parsed = command.safeParse(await req.json().catch(()=>null));
  if (!parsed.success) return reply({message:'Check the rates, targets and payment details.'},400);
  const b = parsed.data;
  const agentId = b.agentId;
  try {
    return await prisma.$transaction(async tx=>{
      if (b.action==='configure'){
        const agent=await tx.application.findUnique({where:{id:agentId},select:{...accessFields,email:true}});
        if (!agent || (b.enabled && (!eligible(agent) || !z.email().safeParse(agent.email).success)))
          return reply({message:'Check hiring status, email and authorization dates in Recruitment.'},409);
        const settings={enabled:b.enabled,dailyKg:b.dailyKg,monthlyKg:b.monthlyKg};
        await tx.salesPortal.upsert({where:{agentId},create:{...settings,agentId,code:randomBytes(16).toString('hex')},
          update:{...settings,...(!b.enabled?{version:{increment:1},challenge:null,expires:null}:{})}});
        await tx.application.update({where:{id:agentId},data:{workingTerritory:b.territory||null}});
        await tx.agentRate.create({data:{agentId,fieldPaise:b.fieldPaise,onlinePaise:b.onlinePaise,changedBy:admin.email}});
      } else {
        const summary = await readSales(agentId,tx);
        const sale = summary?.rows.find(r=>r.key===b.key);
        if (!sale?.qualifies || !sale.amount || sale.amount!==b.amount)
          return reply({message:'Sale or commission has changed. Refresh before continuing.'},409);
        if (b.action==='approve' && sale.stage==='For review'){
          await tx.agentPayout.create({data:{saleKey:b.key,agentId,amountPaise:sale.amount,approvedBy:admin.email}});
        } else if (b.action==='paid' && sale.stage==='Approved'){
          const updated=await tx.agentPayout.updateMany({where:{saleKey:b.key,agentId,paidAt:null},
            data:{paidAt:new Date(),paidBy:admin.email,reference:b.reference}});
          if (!updated.count) return reply({message:'Already recorded.'},409);
        } else return reply({message:'Refresh the payout status.'},409);
      }
      return reply({success:true});
    },{isolationLevel:'Serializable'});
  } catch {return reply({message:'Could not save. Refresh to check for other updates.'},409);}
}

