import { after, NextRequest } from 'next/server';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { encodeAnalyticsCheckoutContext, ANALYTICS_CHECKOUT_CONTEXT_COOKIE, ANALYTICS_CONSENT_COOKIE } from '@/lib/ecommerce-analytics';
const m = vi.hoisted(() => ({
  order:vi.fn(), session:vi.fn(), token:vi.fn(), limit:vi.fn(), claim:vi.fn(), release:vi.fn(), admin:vi.fn(), config:vi.fn(), after:vi.fn(),
}));
vi.mock('next/server', async importOriginal => ({ ...(await importOriginal<typeof import('next/server')>()), after:m.after }));
vi.mock('@/lib/prisma',()=>({prisma:{order:{findUnique:m.order}}}));
vi.mock('@/lib/auth',()=>({getClientIp:()=> 'test-ip', checkRateLimitDistributed:m.limit, getAdminSessionFromRequestAsync:m.admin}));
vi.mock('@/lib/cashfree',()=>({getCashfreeConfig:m.config}));
vi.mock('@/lib/customerAuth',()=>({getCustomerSessionFromRequest:m.session,verifyOrderAccessToken:m.token,ORDER_ACCESS_COOKIE_NAME:'order_access'}));
vi.mock('@/lib/distributedSecurity',()=>({claimCheckoutIdempotencyKey:m.claim,releaseCheckoutIdempotencyKey:m.release,isDistributedSecurityConfigured:()=>true}));
import { GET, POST } from '@/app/api/analytics/purchase/route';
import { reportGAPurchase, scheduleGAPurchaseFromVerifiedCheckout } from '@/lib/ga4-purchase-server';
const origin='https://www.kamadhenuhoneyfarms.in';
const now=Date.parse('2026-12-29T08:30:00Z');
const context={clientId:'123456.1798500000',sessionId:Math.floor((now-120000)/1000),capturedAt:now-60000};
const gatewayPayment={provider:'CASHFREE',status:'PAID',currency:'INR',amount:498,cashfreePaymentId:'cf-pay',cashfreeOrderId:'cf-order',paidAt:new Date(now-30000)};
const order={id:'internal-private-order',customerId:'private-customer',orderNumber:'KHF-ORD-2026-5',
  createdAt:new Date(now-60000),paymentStatus:'PAID',orderStatus:'CONFIRMED',paymentMethod:'CASHFREE',
  cashfreePaymentId:'cf-pay',cashfreeOrderId:'cf-order',subtotal:449,discount:0,shippingFee:49,total:498,currency:'INR',
  codBalanceCollectedAt:null,
  items:[{productId:'p1',weightVariant:'500g',quantity:1,unitPrice:449,totalPrice:449}],payments:[gatewayPayment]};
function req({consent=true,requestOrigin=origin,bodyContext=context,path='/api/analytics/purchase',method='POST',cookieContext=true}:{
  consent?:boolean;requestOrigin?:string;bodyContext?:unknown;path?:string;method?:string;cookieContext?:boolean;
}={}){
  const headers:Record<string,string>={'Content-Type':'application/json',origin:requestOrigin};
  headers.cookie=[consent?ANALYTICS_CONSENT_COOKIE+'=allow':'',cookieContext?ANALYTICS_CHECKOUT_CONTEXT_COOKIE+'='+encodeAnalyticsCheckoutContext(context):''].filter(Boolean).join('; ');
  return new NextRequest(origin+path,{method,headers,...(method==='POST'?{body:JSON.stringify({orderNumber:order.orderNumber,token:'private-order-token',context:bodyContext,price:1})}:{})});
}
const network=vi.fn();
beforeEach(()=>{
  vi.resetAllMocks(); vi.useFakeTimers();vi.setSystemTime(now);
  vi.stubEnv('VERCEL_ENV','production');vi.stubEnv('GA4_MEASUREMENT_API_SECRET','fixture-secret');
  m.order.mockResolvedValue(order);m.session.mockResolvedValue({id:order.customerId});m.token.mockReturnValue(null);
  m.limit.mockResolvedValue({allowed:true});m.claim.mockResolvedValue(true);m.release.mockResolvedValue(undefined);
  m.config.mockReturnValue({env:'production'});m.admin.mockResolvedValue(null);network.mockResolvedValue(new Response(null,{status:204}));vi.stubGlobal('fetch',network);
});
afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.unstubAllEnvs()});
describe('GA4 paid-order delivery, consent and deduplication',()=>{
 it('POST sends authoritative INR amounts, actual timestamp, Merchant SKU and no order or customer PII',async()=>{
  expect(await (await POST(req())).json()).toEqual({sent:true});
  expect(network).toHaveBeenCalledOnce();
  const [url, opts]=network.mock.calls[0];expect(url.origin).toBe('https://www.google-analytics.com');
  const data=JSON.parse(opts.body);expect(data).toMatchObject({client_id:context.clientId,timestamp_micros:gatewayPayment.paidAt.getTime()*1000,consent:{ad_user_data:'DENIED',ad_personalization:'DENIED'},events:[{name:'purchase',params:{currency:'INR',value:449,shipping:49,session_id:context.sessionId,items:[{item_id:'p1-500g',price:449,quantity:1}]}}]});
  expect(data.events[0].params.transaction_id).toMatch(/^[a-f0-9]{64}$/);
  expect(opts.body).not.toMatch(/private-order-token|private-customer|internal-private-order|cf-pay|cf-order|KHF-ORD/);
 });
 it('both receipt and verified checkout use the SAME claim and transaction ID',async()=>{
  await POST(req());
  m.claim.mockResolvedValue(false);
  expect((await reportGAPurchase(req({path:'/api/checkout/return',method:'GET',requestOrigin:'https://payments.cashfree.com'}),{orderNumber:order.orderNumber,token:'private-order-token'})).status).toBe(409);
  expect(m.claim.mock.calls[0][0]).toBe(m.claim.mock.calls[1][0]);expect(network).toHaveBeenCalledOnce();
 });
 it('schedules the return backup only with a matching canonical checkout and consented context',async()=>{
  scheduleGAPurchaseFromVerifiedCheckout(req({path:'/api/checkout/return',method:'GET'}),order.orderNumber,'private-order-token');
  expect(after).toHaveBeenCalledOnce();
  expect(network).not.toHaveBeenCalled();
  await m.after.mock.calls[0][0]();
  expect(network).toHaveBeenCalledOnce();
  m.after.mockClear();
  scheduleGAPurchaseFromVerifiedCheckout(req({path:'/api/checkout/verify',consent:false}),order.orderNumber,undefined);
  scheduleGAPurchaseFromVerifiedCheckout(req({path:'/api/checkout/verify',cookieContext:false}),order.orderNumber,undefined);
  scheduleGAPurchaseFromVerifiedCheckout(req({path:'/api/checkout/verify',requestOrigin:'https://other.example'}),order.orderNumber,undefined);
  scheduleGAPurchaseFromVerifiedCheckout(req(),order.orderNumber,undefined);
  expect(after).not.toHaveBeenCalled();
 });
 it('fails closed with no secret, no consent, invalid context, wrong origin, preview or unsupported gateway',async()=>{
  expect((await POST(req({consent:false}))).status).toBe(403);
  expect((await POST(req({requestOrigin:'https://other.example'}))).status).toBe(403);
  expect((await POST(req({bodyContext:{...context,sessionId:1}}))).status).toBe(400);
  vi.stubEnv('VERCEL_ENV','preview');expect((await POST(req())).status).toBe(503);
  vi.stubEnv('VERCEL_ENV','production');m.config.mockReturnValue({env:'sandbox'});expect((await POST(req())).status).toBe(503);
  m.config.mockReturnValue({env:'production'});vi.stubEnv('GA4_MEASUREMENT_API_SECRET','');expect((await POST(req())).status).toBe(503);
  expect(network).not.toHaveBeenCalled();
 });
 it('never counts unauthorized, pending, refunded, partial COD, wrong payment ID, mismatched amount or future payment',async()=>{
  m.session.mockResolvedValue({id:'not-owner'});expect((await POST(req())).status).toBe(403);
  m.session.mockResolvedValue({id:order.customerId});
  for (const o of [
    {...order,paymentStatus:'PAYMENT_PENDING'}, {...order,paymentStatus:'REFUNDED'},
    {...order,paymentStatus:'COD_ADVANCE_PAID',paymentMethod:'COD'},
    {...order,payments:[{...gatewayPayment,cashfreePaymentId:'another-payment'}]},
    {...order,payments:[{...gatewayPayment,amount:1}]},
    {...order,payments:[{...gatewayPayment,paidAt:new Date(now+1)}]},
    {...order,paymentStatus:'FULLY_PAID',paymentMethod:'COD',codBalanceCollectedAt:null},
  ]) {
    m.order.mockResolvedValue(o);expect(await (await POST(req())).json()).toEqual({sent:false});
  }
  expect(network).not.toHaveBeenCalled();expect(m.claim).not.toHaveBeenCalled();
 });
 it('records a fully paid COD only when the balance is collected',async()=>{
  const collection=new Date(now-1000);
  m.order.mockResolvedValue({...order,paymentMethod:'COD',paymentStatus:'FULLY_PAID',codBalanceCollectedAt:collection,payments:[{...gatewayPayment,amount:249}]});
  expect(await (await POST(req())).json()).toEqual({sent:true});
  expect(JSON.parse(network.mock.calls[0][1].body).timestamp_micros).toBe(collection.getTime()*1000);
 });
 it('releases claim on network failure, allowing a later genuine retry',async()=>{
  network.mockRejectedValueOnce(Error('unavailable'));
  expect((await POST(req())).status).toBe(502);
  expect(m.release).toHaveBeenCalledWith(m.claim.mock.calls[0][0]);
  expect(await (await POST(req())).json()).toEqual({sent:true});
 });
 it('admin diagnostics exposes config booleans only and never sends purchases',async()=>{
  const request=req({method:'GET'});
  expect((await GET(request)).status).toBe(403);
  m.admin.mockResolvedValue({email:'admin@example.com'});
  const response=await GET(request);const data=await response.json();
  expect(data).toMatchObject({measurementId:'G-D5QL787Y23',production:true,liveCashfree:true,secretConfigured:true,readyToAttemptDelivery:true,distributedDeduplicationConfigured:true});
  expect(JSON.stringify(data)).not.toContain('fixture-secret');expect(network).not.toHaveBeenCalled();
 });
});
