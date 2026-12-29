import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const fixture = vi.hoisted(()=>{
 const state:any={admin:true,sales:false,shop:null,requests:new Map(),activity:null,prices:[],inventory:[]};
 const tx:any={
   shop:{findUnique:vi.fn(async({where}:any)=>where.id===state.shop?.id?state.shop:null),update:vi.fn()},
   wholesalePrice:{findMany:vi.fn(async()=>state.prices)},
   productInventory:{findMany:vi.fn(async()=>state.inventory)},
   retailerRequest:{findUnique:vi.fn(async({where}:any)=>state.requests.get(where.id)||null),create:vi.fn(async({data}:any)=>{state.requests.set(data.id,data);return data;})},
   shopActivity:{create:vi.fn(async({data}:any)=>{state.activity=data;return data;})},
   shopOrder:{create:vi.fn()},shopPayment:{create:vi.fn()},
 };
 tx.$transaction=vi.fn(async(fn:any)=>fn(tx));
 return {state,tx};
});
vi.mock('@/lib/prisma',()=>({prisma:fixture.tx}));
vi.mock('@/lib/auth',()=>({getAdminSessionFromRequestAsync:vi.fn(async()=>fixture.state.admin?{role:'ADMIN'}:null),getJwtSecret:()=> 'fixture-only-012345678901234567890123456789'}));
vi.mock('@/lib/salesAuth',()=>({getSalesSessionFromRequest:vi.fn(async()=>fixture.state.sales?{id:'agent-1'}:null)}));
import {POST as requestOrder} from '@/app/api/shops/[id]/orders/route';
import {POST as oldAdminRoute} from '@/app/api/admin/shops/[id]/orders/route';
const requestId='12345678-1234-1234-1234-123456789abc';
const line={sku:'p1-500g',quantity:10,expectedPricePaise:32500};
const body={requestId,items:[line]};
function req(payload:unknown, origin='https://admin.kamadhenuhoneyfarms.in'){
 return new NextRequest('https://admin.kamadhenuhoneyfarms.in/api/shops/shop-1/orders',{method:'POST',headers:{host:'admin.kamadhenuhoneyfarms.in',origin,'content-type':'application/json'},body:JSON.stringify(payload)});
}
const ctx={params:Promise.resolve({id:'shop-1'})};
beforeEach(()=>{
 vi.clearAllMocks();
 Object.assign(fixture.state,{admin:true,sales:false,shop:{id:'shop-1',status:'ACTIVE',salespersonId:'agent-1',salespersonSnapshotName:'Fixture Agent'},requests:new Map(),activity:null,prices:[{sku:'p1-500g',pricePaise:32500,minimumQty:2,enabled:true}],inventory:[{id:'p1',stockStatus:'IN_STOCK'}]});
});
describe('administrator repeat wholesale requests',()=>{
 it('quotes 10 jars at ₹325 = ₹3250, preserves assigned agent and writes no sale or payment',async()=>{
  const response=await requestOrder(req({...body,items:[{...line,unitPrice:190,kgPerUnit:99}]}),ctx);
  expect(response.status).toBe(201);expect(await response.json()).toMatchObject({success:true,totalPaise:325000,status:'REQUESTED'});
  expect(fixture.state.requests.get(requestId)).toMatchObject({shopId:'shop-1',totalPaise:325000,items:[{sku:'p1-500g',quantity:10,pricePaise:32500,kg:.5}],status:'REQUESTED'});
  expect(JSON.parse(fixture.state.activity.metadata)).toMatchObject({retailerRequestId:requestId,salespersonId:'agent-1',salespersonName:'Fixture Agent'});
  expect(fixture.tx.shopOrder.create).not.toHaveBeenCalled();expect(fixture.tx.shopPayment.create).not.toHaveBeenCalled();expect(fixture.tx.shop.update).not.toHaveBeenCalled();
 });
 it('the old admin URL follows exactly the same pricing and request workflow',async()=>{
  expect((await oldAdminRoute(req(body),ctx)).status).toBe(201);
  expect(fixture.state.requests.get(requestId).status).toBe('REQUESTED');
  expect(fixture.tx.shopOrder.create).not.toHaveBeenCalled();
 });
 it.each([{items:[{...line,expectedPricePaise:19000}]},{items:[{...line,quantity:1}]},{items:[line,line]},{items:[{...line,sku:'unknown'}]}])('rejects invalid or stale quote %j',async x=>{
  expect((await requestOrder(req({...body,...x}),ctx)).status).toBe(409);
  expect(fixture.tx.retailerRequest.create).not.toHaveBeenCalled();
 });
 it('rejects out of stock',async()=>{
  fixture.state.inventory[0].stockStatus='RESTOCKING_SOON';
  expect((await requestOrder(req(body),ctx)).status).toBe(409);expect(fixture.tx.retailerRequest.create).not.toHaveBeenCalled();
 });
 it('rejects legacy price/payment payloads on both endpoints',async()=>{
  const legacy={items:[{productName:'Honey',quantity:10,unitPrice:190}],paymentStatus:'PAID',deliveryStatus:'DELIVERED'};
  for(const route of [requestOrder,oldAdminRoute])expect((await route(req(legacy),ctx)).status).toBe(400);
  expect((await requestOrder(req({...body,paymentStatus:'PAID'}),ctx)).status).toBe(400);
  expect(fixture.tx.retailerRequest.create).not.toHaveBeenCalled();expect(fixture.tx.shopOrder.create).not.toHaveBeenCalled();
 });
 it('prevents duplicate exact retries even if prices subsequently change and rejects different items or shops',async()=>{
  expect((await requestOrder(req(body),ctx)).status).toBe(201);
  fixture.state.prices[0].pricePaise=35000;
  const repeat=await requestOrder(req(body),ctx);expect(repeat.status).toBe(200);expect(await repeat.json()).toMatchObject({replayed:true,totalPaise:325000});
  expect((await requestOrder(req({...body,items:[{...line,quantity:12}]}),ctx)).status).toBe(409);
  fixture.state.shop.id='shop-2';expect((await requestOrder(req(body),{params:Promise.resolve({id:'shop-2'})})).status).toBe(409);
  expect(fixture.tx.retailerRequest.create).toHaveBeenCalledTimes(1);
 });
 it('blocks inactive shop and unauthorized/cross-origin requests',async()=>{
  fixture.state.shop.status='CLOSED';expect((await requestOrder(req(body),ctx)).status).toBe(404);
  expect((await requestOrder(req(body,'https://evil.example'),ctx)).status).toBe(403);
  fixture.state.admin=false;expect((await requestOrder(req(body),ctx)).status).toBe(401);
  fixture.state.sales=true;expect((await requestOrder(req(body),ctx)).status).toBe(403);
  expect(fixture.tx.retailerRequest.create).not.toHaveBeenCalled();
 });
});
