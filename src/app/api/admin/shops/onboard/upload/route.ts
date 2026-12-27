import {NextRequest,NextResponse} from 'next/server';
import {getAdminSessionFromRequestAsync} from '@/lib/auth';
import {sameOrigin} from '@/lib/retailer-auth';
import {POST as upload} from '@/app/api/upload/route';
export async function POST(req:NextRequest){
 if(!sameOrigin(req))return NextResponse.json({success:false,message:'Invalid request origin.'},{status:403});
 if(!await getAdminSessionFromRequestAsync(req))return NextResponse.json({success:false,message:'Administrator session required.'},{status:401});
 return upload(req);
}
