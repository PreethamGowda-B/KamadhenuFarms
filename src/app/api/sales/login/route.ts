import { NextRequest, NextResponse } from 'next/server';
import { createHmac, randomInt } from 'node:crypto';
import { prisma } from '@/lib/prisma';
import { signSalesJwt, SALES_COOKIE_NAME } from '@/lib/salesAuth';
import { checkRateLimitDistributed, getClientIp, getJwtSecret } from '@/lib/auth';
import { sendEmail } from '@/lib/email';
import { sameOrigin } from '@/lib/retailer-auth';
import { eligible } from '@/lib/agentPolicy';
import { accessFields } from '@/lib/agentSales';
import { z } from 'zod';

const deny = (message = 'Check your agent ID and access with the farm.',status=401) =>
  NextResponse.json({success:false,message},{status});
const sent = () => NextResponse.json({success:true, pending:true});
const sessionLength = 12*3600;

export async function POST(req: NextRequest) {
  try {
    if (!sameOrigin(req)) return deny();
    const body = await req.json().catch(()=>null);
    const identifier = String(body?.identifier ?? '').trim().toUpperCase();
    const verify = body?.code !== undefined;
    if (!/^[A-Z0-9-]{5,48}$/.test(identifier)) return deny();
    const ip = getClientIp(req);
    if (!(await checkRateLimitDistributed('sales:'+verify+':'+ip,verify?20:10,15*60000)).allowed)
      return deny('Too many attempts. Try again in 15 minutes.',429);
    const agent = await prisma.application.findUnique({where:{applicationNo:identifier},select:{
      ...accessFields, id:true, applicationNo:true, fullName:true, email:true, mobileNumber:true,
      workingTerritory:true, preferredSalesArea:true, salesPortal:{select:{enabled:true,version:true}},
    }});
    if (!agent?.salesPortal?.enabled || !eligible(agent) || !z.email().safeParse(agent.email).success)
      return verify ? deny() : sent();
    const agentId = agent.id;
    const version = agent.salesPortal.version;
    const digest = (code:string)=>createHmac('sha256',getJwtSecret())
      .update(JSON.stringify(['agent-otp',agentId,agent.email,version,code])).digest('hex');
    const now = Date.now();
    if (!verify) {
      if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return deny('Email sign-in is unavailable. Contact the farm.',503);
      const code = String(randomInt(100000,1000000));
      const challenge = digest(code);
      const issued = await prisma.salesPortal.updateMany({
        where:{agentId,enabled:true,version,OR:[{expires:null},{expires:{lte:new Date(now+4*60000)}}]},
        data:{challenge,expires:new Date(now+5*60000),attempts:0}
      });
      if (!issued.count) return sent();
      const mail = await sendEmail({to:agent.email,subject:'Your Kamadhenu sales portal sign-in code',
        html:'<h2>Sign in to the sales portal</h2><p>Your one-time code is <strong>'+code+'</strong>. It expires in five minutes.</p><p>Never share this code. If you did not request it, ignore this message.</p>'});
      if (!mail.success) {
        await prisma.salesPortal.updateMany({where:{agentId,challenge},data:{challenge:null,expires:null}});
        return deny('Email delivery failed. Try again shortly.',503);
      }
      return sent();
    }
    if (typeof body.code!=='string' || !/^\d{6}$/.test(body.code)) return deny('Enter the six-digit code.',400);
    const window = {agentId,enabled:true,version,expires:{gt:new Date(now)},attempts:{lt:5}};
    // Consume atomically so simultaneous submissions cannot reuse the same code.
    const consumed = await prisma.salesPortal.updateMany({where:{...window,challenge:digest(body.code)},
      data:{challenge:null,expires:null,attempts:0}});
    if (!consumed.count) {
      await prisma.salesPortal.updateMany({where:window,data:{attempts:{increment:1}}});
      return deny('Invalid or expired code. Request a new one if needed.');
    }
    const salesperson = {id:agentId, applicationNo:agent.applicationNo, fullName:agent.fullName,
      mobileNumber:agent.mobileNumber, workingTerritory:agent.workingTerritory || agent.preferredSalesArea};
    const token = signSalesJwt({...salesperson,role:'SALES_EXECUTIVE',version},sessionLength);
    const response = NextResponse.json({success:true,salesperson});
    response.cookies.set(SALES_COOKIE_NAME,token,{httpOnly:true,secure:process.env.NODE_ENV==='production',
      sameSite:'lax',path:'/',maxAge:sessionLength});
    return response;
  } catch {
    return deny('Sign-in unavailable. Please try again later.',503);
  }
}
