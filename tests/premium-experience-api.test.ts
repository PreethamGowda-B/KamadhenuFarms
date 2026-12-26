import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(()=>({customer:vi.fn(),admin:vi.fn(),query:vi.fn(),execute:vi.fn(),orders:vi.fn(),rewards:vi.fn(),referrals:vi.fn(),inventory:vi.fn()}));
vi.mock('@/lib/customerAuth',()=>({getCustomerSessionFromRequest:mocks.customer}));
vi.mock('@/lib/auth',()=>({getAdminSessionFromRequestAsync:mocks.admin}));
vi.mock('@/lib/prisma',()=>({prisma:{$queryRaw:mocks.query,$executeRaw:mocks.execute,order:{findMany:mocks.orders},referralReward:{findMany:mocks.rewards},referralOffer:{findMany:mocks.referrals}}}));
vi.mock('@/lib/merchant-inventory',()=>({readMerchantOffers:mocks.inventory}));
import { GET, POST } from '@/app/api/premium/route';
import { merchantOffers } from '@/lib/merchant-catalog';
const origin='https://www.kamadhenuhoneyfarms.in';
const url=origin+'/api/premium';
const get=(view:string)=>GET(new NextRequest(url+'?view='+view));
const post=(body:object,from=origin)=>POST(new NextRequest(url,{method:'POST',headers:{origin:from,'content-type':'application/json'},body:JSON.stringify(body)}));
beforeEach(()=>{
  vi.resetAllMocks();vi.unstubAllEnvs();vi.stubEnv('VERCEL_ENV','production');vi.stubEnv('KMD_WEB_AI_ENABLE','false');
  mocks.customer.mockResolvedValue({id:'customer-a',name:'Test Customer'});
  mocks.admin.mockResolvedValue(null);
  mocks.query.mockResolvedValue([]);mocks.execute.mockResolvedValue(1);
  mocks.orders.mockResolvedValue([]);mocks.rewards.mockResolvedValue([]);mocks.referrals.mockResolvedValue([]);
  mocks.inventory.mockResolvedValue(merchantOffers([]));
});
describe('Premium API safety',()=>{
  it('rejects cross-origin mutations and unauthenticated admin/customer data reads',async()=>{
    expect((await post({action:'plan-request'},'https://other.example')).status).toBe(403);
    mocks.customer.mockResolvedValue(null);
    expect((await get('account')).status).toBe(401);
    expect((await get('admin')).status).toBe(401);
    expect((await post({action:'batch-save'})).status).toBe(401);
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it('limits membership data to paid delivered orders of the signed-in customer',async()=>{
    mocks.orders.mockResolvedValue([{subtotal:1200,discount:100}]);
    const result=await get('account');
    expect(result.status).toBe(200);
    expect((await result.json()).progress.points).toBe(11);
    expect(mocks.orders).toHaveBeenCalledWith(expect.objectContaining({where:{customerId:'customer-a',orderStatus:'DELIVERED',paymentStatus:{in:['PAID','FULLY_PAID']}}}));
    expect(mocks.rewards).toHaveBeenCalledWith(expect.objectContaining({where:{customerId:'customer-a',isUsed:false,status:'ACTIVE'}}));
    expect(mocks.query.mock.calls[0]).toContain('customer-a');
  });
  it('checks published batch only and reports missing record',async()=>{
    expect((await get('batch&code=KHF-1')).status).toBe(404);
    expect(mocks.query.mock.calls[0][0].join(' ')).toContain('"published" = true');
    expect((await get('batch&code=bad%20code')).status).toBe(400);
  });
  it('blocks preview writes while retaining free local shopping recommendations',async()=>{
    vi.stubEnv('VERCEL_ENV','preview');
    expect((await post({action:'plan-request',offerId:'p1-500g',quantity:1,intervalDays:30})).status).toBe(403);
    expect(mocks.execute).not.toHaveBeenCalled();
    const response=await post({action:'guide-question',question:'What gift is good?',allowAi:true});
    expect(await response.json()).toMatchObject({success:true,intent:'gift',mode:'local'});
  });
  it('uses the customer session to scope cancellation and rejects bad plan variants',async()=>{
    const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
    expect((await post({action:'plan-cancel',id,customerId:'customer-b'})).status).toBe(200);
    expect(mocks.execute.mock.calls[0]).toContain('customer-a');
    expect(mocks.execute.mock.calls[0]).not.toContain('customer-b');
    expect((await post({action:'plan-request',offerId:'p1-500g',quantity:0,intervalDays:30})).status).toBe(400);
    mocks.inventory.mockResolvedValue(merchantOffers([{id:'p1',stockStatus:'OUT_OF_STOCK'}]));
    expect((await post({action:'plan-request',offerId:'p1-500g',quantity:1,intervalDays:30})).status).toBe(409);
  });
});
