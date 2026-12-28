import { prisma } from './prisma';
import type { Prisma } from '@prisma/client';
import { eligible, netGrams, salesSummary } from './agentPolicy';

export const trackingCookie = 'khf_sales_link';
export const accessFields = { status:true, isAuthActive:true, authValidFrom:true, authValidUntil:true } as const;

export async function referringAgent(code: string|undefined, mobile: string, email: string) {
  if (!code || !/^[a-f0-9]{32}$/.test(code)) return null;
  try {
    const portal = await prisma.salesPortal.findUnique({where:{code}, select:{agentId:true, enabled:true,
      agent:{select:{...accessFields, mobileNumber:true, whatsAppNumber:true, email:true}}}});
    if (!portal?.enabled || !eligible(portal.agent)) return null;
    const a = portal.agent;
    if ([a.mobileNumber,a.whatsAppNumber].some(x => x.replace(/\D/g,'').slice(-10) === mobile)
      || a.email.trim().toLowerCase() === email.trim().toLowerCase()) return null;
    return portal.agentId;
  } catch {
    console.error('Sales attribution unavailable');
    return null;
  }
}

export async function readSales(agentId: string, db: Prisma.TransactionClient = prisma) {
  const [portal, field, online] = await Promise.all([
    db.salesPortal.findUnique({where:{agentId}, select:{dailyKg:true, monthlyKg:true, code:true,
      rates:{orderBy:{startsAt:'desc'}}, payouts:true}}),
    db.shopOrder.findMany({where:{salespersonId:agentId},
      select:{id:true,orderNo:true,createdAt:true,totalAmount:true,kg:true,paymentStatus:true,deliveryStatus:true}}),
    db.order.findMany({where:{agentSale:{agentId}},select:{id:true,orderNumber:true,createdAt:true,total:true,
      orderStatus:true,paymentStatus:true,items:{select:{weightVariant:true,quantity:true}}}})
  ]);
  if (!portal) return null;
  const summary = salesSummary([
    ...field.map(o=>({key:'field-'+o.id,channel:'field' as const,number:o.orderNo,date:o.createdAt,
      value:o.totalAmount,grams:Math.round((o.kg||0)*1000),payment:o.paymentStatus,delivery:o.deliveryStatus})),
    ...online.map(o=>({key:'online-'+o.id,channel:'online' as const,number:o.orderNumber,date:o.createdAt,
      value:o.total,grams:netGrams(o.items),payment:o.paymentStatus,delivery:o.orderStatus})),
  ], portal.rates, portal.payouts);
  const rate = portal.rates[0];
  return {...summary, dailyKg:portal.dailyKg, monthlyKg:portal.monthlyKg, code:portal.code,
    fieldPaise:rate?.fieldPaise ?? 0, onlinePaise:rate?.onlinePaise ?? 0};
}
