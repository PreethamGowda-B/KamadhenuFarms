import {NextRequest,NextResponse} from 'next/server';
import {getAdminSessionFromRequestAsync} from '@/lib/auth';
import {sameOrigin} from '@/lib/retailer-auth';
import {POST as createShop} from '@/app/api/shops/route';
export const dynamic='force-dynamic';
const deny=()=>NextResponse.json({success:false,message:'Administrator session required.'},{status:401});
export async function GET(req:NextRequest){
 if(!await getAdminSessionFromRequestAsync(req))return deny();
 return NextResponse.json({success:true,salesperson:{id:'ADMIN',applicationNo:'KHF-ADMIN',fullName:'Kamadhenu Admin',workingTerritory:'Karnataka'}},{headers:{'Cache-Control':'private, no-store'}});
}
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return NextResponse.json({success:false,message:'Invalid request origin.'},{status:403});
 if(!await getAdminSessionFromRequestAsync(req))return deny();
 return createShop(req);
}
