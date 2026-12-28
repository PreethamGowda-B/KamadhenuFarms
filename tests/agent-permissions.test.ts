import { describe,it,expect,vi,beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as requestOrder } from '@/app/api/sales/partner/route';
import { POST as manage } from '@/app/api/admin/sales-team/route';

const m=vi.hoisted(()=>({
  admin:vi.fn(),agent:vi.fn(),assigned:vi.fn(),create:vi.fn(),activity:vi.fn(),payout:vi.fn(),paid:vi.fn(),read:vi.fn(),
}));
vi.mock('@/lib/auth',()=>({getAdminSessionFromRequestAsync:m.admin, checkRateLimitDistributed:async()=>({allowed:true})}));
vi.mock('@/lib/salesAuth',()=>({getSalesSessionFromRequest:m.agent}));
vi.mock('@/lib/agentSales',()=>({readSales:m.read}));
vi.mock('@/lib/wholesale-catalog',()=>({readWholesaleCatalog:async()=>[
  {sku:'p1-500g',pricePaise:42500,minimumQty:2,available:true}
]}));
vi.mock('@/lib/prisma',()=>({prisma:{$transaction:async(fn: (db:unknown)=>unknown)=>fn({
  shop:{findFirst:m.assigned},retailerRequest:{findFirst:async()=>null,create:m.create},
  shopActivity:{create:m.activity},agentPayout:{create:m.payout,updateMany:m.paid}
})}}));
function req(body:object){
  return new NextRequest('https://example.com/api',{method:'POST',headers:{host:'example.com',origin:'https://example.com'},body:JSON.stringify(body)});
}
const data={shopId:'shopA',requestId:'00000000-0000-4000-a000-000000000000',salespersonId:'someone-else',
  items:[{sku:'p1-500g',quantity:2,expectedPricePaise:42500,unitPrice:1}]};
const approval={agentId:'agentA',key:'field-A',amount:12000,action:'approve'};
describe('Partner permissions',()=>{
  beforeEach(()=>{
    vi.resetAllMocks();
    m.agent.mockResolvedValue({id:'agentA',fullName:'Demo'});
    m.assigned.mockResolvedValue({id:'shopA'});
    m.create.mockResolvedValue({id:'request'});
    m.read.mockResolvedValue({rows:[{...approval,qualifies:true,stage:'For review'}]});
  });
  it('requires owner approval and server prices before crediting any order',async()=>{
    expect((await requestOrder(req(data))).status).toBe(200);
    expect(m.create).toHaveBeenCalledWith({data:expect.objectContaining({status:'REQUESTED',totalPaise:85000})});
    expect(m.activity.mock.calls[0][0].data.userId).toBe('agentA');
    expect((await requestOrder(req({...data,items:[{...data.items[0],expectedPricePaise:1}]}))).status).toBe(409);
    expect(m.create).toHaveBeenCalledTimes(1);
  });
  it('blocks other shops and agent self-approval',async()=>{
    m.assigned.mockResolvedValue(null);
    expect((await requestOrder(req(data))).status).toBe(401);
    expect(m.assigned).toHaveBeenCalledWith(expect.objectContaining({where:{id:'shopA',salespersonId:'agentA'}}));
    expect(m.create).not.toHaveBeenCalled();
    expect((await manage(req(approval))).status).toBe(403);
    expect(m.payout).not.toHaveBeenCalled();
  });
  it('requires the computed amount and a separate approval before a payment can be recorded',async()=>{
    m.admin.mockResolvedValue({email:'owner@example.com'});
    const payment={...approval,action:'paid',reference:'receipt'};
    expect((await manage(req({...approval,amount:25000}))).status).toBe(409);
    expect((await manage(req(payment))).status).toBe(409);
    expect((await manage(req(approval))).status).toBe(200);
    expect(m.payout.mock.calls[0][0].data.amountPaise).toBe(12000);
    m.read.mockResolvedValue({rows:[{...approval,qualifies:true,stage:'Approved'}]});
    m.paid.mockResolvedValueOnce({count:1}).mockResolvedValueOnce({count:0});
    expect((await manage(req(payment))).status).toBe(200);
    expect((await manage(req(payment))).status).toBe(409);
    expect(m.paid.mock.calls[0][0].where).toEqual({saleKey:'field-A',agentId:'agentA',paidAt:null});
  });
});
