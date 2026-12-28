import {beforeEach,describe,it,expect,vi} from 'vitest';
import {NextRequest} from 'next/server';
import {buildWholesaleCatalog,quoteFirstOrder} from '@/lib/retailer-policy';

const fixture=vi.hoisted(()=>{
 const state:any={shop:null,request:null,order:null,payments:[],activity:null,seq:0,admin:false,sales:true,rates:[]};
 const db:any={
  wholesalePrice:{findMany:vi.fn(async()=>state.rates)},
  productInventory:{findMany:vi.fn(async()=>[])},
  shopSequence:{upsert:vi.fn(async()=>({lastSeq:++state.seq}))},
  shop:{create:vi.fn(async({data}:any)=>state.shop={id:'shop-1',...data}),findUnique:vi.fn(async({where}:any)=>where.id==='shop-1'?state.shop:null),update:vi.fn(async({data}:any)=>{for(const [key,value] of Object.entries(data))state.shop[key]=typeof value==='object'&&value!==null&&'increment' in value?(state.shop[key]||0)+(value as any).increment:value;return state.shop;})},
  shopRequirement:{create:vi.fn()},shopVisit:{create:vi.fn()},adminNotification:{create:vi.fn()},shopReminder:{create:vi.fn()},
  shopActivity:{create:vi.fn(async({data}:any)=>{if(data.activityType==='ORDER_REQUESTED')state.activity=data;return data;}),findFirst:vi.fn(async()=>state.activity)},
  retailerRequest:{create:vi.fn(async({data}:any)=>state.request={id:'request-1',...data}),findUnique:vi.fn(async()=>state.request),updateMany:vi.fn(async({where,data}:any)=>{if(state.request.status!==where.status)return {count:0};Object.assign(state.request,data);return {count:1};}),update:vi.fn(async({data}:any)=>Object.assign(state.request,data))},
  shopOrder:{create:vi.fn(async({data}:any)=>state.order={id:'order-1',...data}),findMany:vi.fn(async()=>state.order?[state.order]:[]),findFirst:vi.fn(async({where}:any)=>where.id===state.order?.id&&where.shopId===state.order?.shopId?state.order:null),update:vi.fn(async({data}:any)=>Object.assign(state.order,data))},
  shopPayment:{create:vi.fn(async({data}:any)=>{const p={id:'payment-'+state.payments.length,...data}; state.payments.push(p);return p;}),aggregate:vi.fn(async({where}:any)=>({_sum:{amount:state.payments.filter((p:any)=>p.orderId===where.orderId&&p.shopId===where.shopId).reduce((n:number,p:any)=>n+p.amount,0)}}))},
 };
 db.$transaction=vi.fn(async(fn:any)=>fn(db));
 return {state,db};
});
vi.mock('@/lib/prisma',()=>({prisma:fixture.db}));
vi.mock('@/lib/auth',()=>({getAdminSessionFromRequest:()=>fixture.state.admin?{role:'ADMIN'}:null,getAdminSessionFromRequestAsync:async()=>fixture.state.admin?{role:'ADMIN'}:null,getJwtSecret:()=> 'fixture-only-012345678901234567890123456789'}));
vi.mock('@/lib/salesAuth',()=>({getSalesSessionFromRequest:async()=>fixture.state.sales?{id:'agent-1',fullName:'Test Agent',mobileNumber:'0000000000'}:null}));
import {GET as readCatalog} from '@/app/api/shops/wholesale-catalog/route';
import {POST as onboard} from '@/app/api/shops/route';
import {POST as ownerAction} from '@/app/api/admin/retailers/route';
import {POST as collect} from '@/app/api/shops/[id]/payments/route';
const rates=[{sku:'p1-500g',pricePaise:32500,minimumQty:2,enabled:true},{sku:'p1-1kg',pricePaise:59900,minimumQty:1,enabled:true},{sku:'p2-500g',pricePaise:46900,minimumQty:2,enabled:false}];
const lines=[{sku:'p1-500g',quantity:10,expectedPricePaise:32500},{sku:'p1-1kg',quantity:5,expectedPricePaise:59900}];
const body={shopName:'Synthetic shop',ownerName:'Synthetic',mobile:'0000000000',address:'Fixture',area:'Fixture',city:'Bangalore',pincode:'000000',frontImageUrl:'https://example.test/photo',firstOrderRequired:true,firstOrderItems:lines,paymentMethod:'CREDIT',creditPeriod:'15 Days',creditLimit:'10000',agreedPaymentDate:'2027-01-12',salespersonId:'spoofed'};
function req(path:string,body?:unknown,origin='https://form.kamadhenuhoneyfarms.in') {
 const host='form.kamadhenuhoneyfarms.in';
 return new NextRequest('https://'+host+path,{method:body===undefined?'GET':'POST',headers:{host,origin,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
}
beforeEach(()=>{vi.clearAllMocks();Object.assign(fixture.state,{shop:null,request:null,order:null,payments:[],activity:null,seq:0,admin:false,sales:true,rates});});
describe('wholesale first orders (synthetic route fixtures, no network or database)',()=>{
 it('uses approved prices, never client price or weight',()=>{
  const catalog=buildWholesaleCatalog(rates,[]);
  const result=quoteFirstOrder(lines.map(x=>({...x,unitPrice:1,kgPerUnit:99})),catalog);
  expect(result.totalPaise).toBe(624500);expect(result.items.reduce((sum,x)=>sum+x.quantity*x.kg,0)).toBe(10);
  expect(()=>quoteFirstOrder(lines,buildWholesaleCatalog(rates,[{id:'p1',stockStatus:'OUT_OF_STOCK'}]))).toThrow(/unavailable/);
 });
 it.each([
  {items:[{...lines[0],expectedPricePaise:19000}]},
  {items:[{...lines[0],quantity:1}]},
  {items:[lines[0],lines[0]]},
  {items:[{sku:'p2-500g',quantity:10,expectedPricePaise:46900}]},
  {items:[]}
 ])('rejects stale/invalid/disabled quote %j',async({items})=>{
  expect((await onboard(req('/api/shops',{...body,firstOrderItems:items}))).status).toBe(409);
  expect(fixture.db.shop.create).not.toHaveBeenCalled();
 });
 it('does not leak wholesale rates to the public',async()=>{
  fixture.state.sales=false;expect((await readCatalog(req('/api/shops/wholesale-catalog'))).status).toBe(401);
  expect(fixture.db.wholesalePrice.findMany).not.toHaveBeenCalled();
 });
 it('returns current private catalog to the active agent',async()=>{
  const r=await readCatalog(req('/api/shops/wholesale-catalog'));expect(r.status).toBe(200);expect(r.headers.get('cache-control')).toBe('private, no-store');
  expect((await r.json()).products.map((p:any)=>p.pricePaise)).toEqual([32500,59900]);
 });
 it('registers without first order even if wholesale catalogue is not configured',async()=>{
  fixture.state.rates=[];const r=await onboard(req('/api/shops',{...body,firstOrderRequired:false}));expect(r.status).toBe(200);
  expect(fixture.db.wholesalePrice.findMany).not.toHaveBeenCalled();expect(fixture.state.request).toBeNull();
 });
 it('blocks cross-origin onboarding',async()=>{
  expect((await onboard(req('/api/shops',body,'https://evil.example'))).status).toBe(403);
  expect(fixture.db.shop.create).not.toHaveBeenCalled();
 });
 it('tracks request -> confirmed -> dispatched -> physically delivered -> part collected -> paid; preserves original agent',async()=>{
  const r=await onboard(req('/api/shops',body));expect(r.status).toBe(200);expect(await r.json()).toMatchObject({firstOrderTotal:6245,firstOrderId:'request-1'});
  expect(fixture.state.request).toMatchObject({status:'REQUESTED',totalPaise:624500});expect(fixture.state.shop).toMatchObject({salespersonId:'agent-1',totalOrders:0,totalKgPurchased:0,outstandingAmount:0});
  expect(fixture.state.order).toBeNull();expect(fixture.state.payments).toHaveLength(0);
  fixture.state.admin=true;fixture.state.sales=false;
  const change=async(status:string)=>ownerAction(req('/api/admin/retailers',{action:'status',id:'request-1',status}));
  expect((await change('DELIVERED')).status).toBe(409);
  expect((await change('CONFIRMED')).status).toBe(200);expect((await change('DISPATCHED')).status).toBe(200);
  fixture.state.shop.salespersonId='reassigned-agent';
  expect((await change('DELIVERED')).status).toBe(200);expect((await change('DELIVERED')).status).toBe(409);
  expect(fixture.state.order).toMatchObject({totalAmount:6245,kg:10,paymentStatus:'PENDING',deliveryStatus:'DELIVERED',salespersonId:'agent-1',salesExecutive:'Test Agent'});
  expect(fixture.state.shop).toMatchObject({totalOrders:1,totalKgPurchased:10,outstandingAmount:6245,totalPaidAmount:0});
  const payment=(amount:number,orderId='order-1')=>collect(req('/api/shops/shop-1/payments',{amount,orderId}),{params:Promise.resolve({id:'shop-1'})});
  expect((await payment(7000)).status).toBe(409);expect((await payment(1,'other-shop-order')).status).toBe(400);
  expect((await payment(2000)).status).toBe(200);expect(fixture.state.order.paymentStatus).toBe('PARTIAL');expect(fixture.state.shop.outstandingAmount).toBe(4245);
  expect((await payment(4245)).status).toBe(200);expect(fixture.state.order.paymentStatus).toBe('PAID');expect(fixture.state.shop.outstandingAmount).toBe(0);
  expect((await payment(4245)).status).toBe(409);expect(fixture.state.payments).toHaveLength(2);
  // Ledger attribution supports owner review; no automatic commission/payout.
  expect(fixture.state.order.salespersonId).toBe('agent-1');
 });
});
