import {NextRequest,NextResponse} from 'next/server';
import {getAdminSessionFromRequestAsync} from '@/lib/auth';
import {getSalesSessionFromRequest} from '@/lib/salesAuth';
import {readWholesaleCatalog} from '@/lib/wholesale-catalog';
export const dynamic='force-dynamic';
const json=(v:unknown,status=200)=>NextResponse.json(v,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(req:NextRequest){
  if (!await getAdminSessionFromRequestAsync(req) && !await getSalesSessionFromRequest(req)) return json({success:false,message:'Sales or administrator sign-in required.'},401);
  try { return json({success:true,products:await readWholesaleCatalog()}); }
  catch { return json({success:false,message:'Wholesale catalogue unavailable. Register the shop without an order or ask the owner to configure pricing.'},503); }
}
