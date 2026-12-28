import { NextRequest, NextResponse } from 'next/server';
import { trackingCookie } from '@/lib/agentSales';

export async function GET(req: NextRequest,{params}:{params:Promise<{code:string}>}) {
  const {code} = await params;
  const res = NextResponse.redirect(new URL('/',req.url),302);
  res.headers.set('Cache-Control','private, no-store');
  // Recheck the account at checkout. Never replace the shopper's discount code.
  if (/^[a-f0-9]{32}$/.test(code)) res.cookies.set(trackingCookie,code,{
    path:'/', httpOnly:true, sameSite:'lax', secure: process.env.NODE_ENV === 'production', maxAge:7*86400,
  });
  return res;
}
