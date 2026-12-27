import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
export const dynamic='force-dynamic';
export async function GET() {
  try {
    const access=await prisma.retailerAccess.findMany({where:{publicListing:true},select:{shopId:true}});
    const shops=await prisma.shop.findMany({where:{id:{in:access.map(a=>a.shopId)},status:{notIn:['INACTIVE','CLOSED']}},select:{shopCode:true,shopName:true,area:true,city:true,address:true,pincode:true},orderBy:{shopName:'asc'}});
    return NextResponse.json({shops},{headers:{'Cache-Control':'no-store'}});
  } catch {return NextResponse.json({error:'Store directory unavailable.'},{status:503});}
}
