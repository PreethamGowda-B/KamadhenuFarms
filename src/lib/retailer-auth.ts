import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from './prisma';
import { getJwtSecret } from './auth';

export const RETAIL_COOKIE = 'khf_retail_session';
const TTL = 60 * 60 * 8;
export function hashRetailKey(key: string) { return crypto.createHash('sha256').update(key).digest('hex'); }
export function newRetailKey() { return crypto.randomBytes(32).toString('base64url'); }
function sign(body: string) { return crypto.createHmac('sha256', getJwtSecret()).update('retail-v1:' + body).digest('base64url'); }
export function sessionToken(shopId: string, secretHash: string) {
  const body = Buffer.from(JSON.stringify({shopId, secretHash, exp: Math.floor(Date.now()/1000) + TTL})).toString('base64url');
  return body + '.' + sign(body);
}
export function readSession(token?: string) {
  try {
    if (!token || token.length > 2048) return null;
    const [body, sig, extra] = token.split('.');
    if (!body || !sig || extra) return null;
    const expected = Buffer.from(sign(body)); const given = Buffer.from(sig);
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
    const p = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (typeof p.shopId !== 'string' || typeof p.secretHash !== 'string' || !Number.isSafeInteger(p.exp) || p.exp <= Date.now()/1000) return null;
    return p as {shopId: string; secretHash: string; exp: number};
  } catch { return null; }
}
export async function retailerIdentity(req: NextRequest) {
  const p = readSession(req.cookies.get(RETAIL_COOKIE)?.value);
  if (!p) return null;
  const access = await prisma.retailerAccess.findUnique({where:{shopId:p.shopId}});
  if (!access?.enabled || access.secretHash !== p.secretHash) return null;
  const shop = await prisma.shop.findUnique({where:{id:p.shopId}});
  return shop && !['INACTIVE','CLOSED'].includes(shop.status) ? shop : null;
}
export function setRetailSession(res: NextResponse, token: string) {
  res.cookies.set(RETAIL_COOKIE, token, {httpOnly:true, secure:process.env.NODE_ENV === 'production', sameSite:'strict', path:'/', maxAge:token ? TTL : 0});
  return res;
}
export function sameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  try { return !!origin && new URL(origin).host === host && ['http:','https:'].includes(new URL(origin).protocol); } catch { return false; }
}
