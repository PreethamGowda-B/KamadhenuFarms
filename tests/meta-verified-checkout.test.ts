import { beforeEach, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
const mocks = vi.hoisted(() => ({ findFirst:vi.fn(), session:vi.fn(), admin:vi.fn(), verify:vi.fn(), schedule:vi.fn(), ga:vi.fn() }));
vi.mock('@/lib/prisma',()=>({prisma:{order:{findFirst:mocks.findFirst}}}));
vi.mock('@/lib/auth',()=>({getAdminSessionFromRequest:mocks.admin}));
vi.mock('@/lib/customerAuth',()=>({getCustomerSessionFromRequest:mocks.session,verifyOrderAccessToken:()=>null,createCustomerSession:vi.fn(),attachCustomerSessionCookie:vi.fn(),attachOrderAccessCookie:vi.fn(),signOrderAccessToken:vi.fn(),ORDER_ACCESS_COOKIE_NAME:'order_access'}));
vi.mock('@/lib/cashfreeVerify',()=>({verifyCashfreeOrderStatus:mocks.verify}));
vi.mock('@/lib/meta-purchase-server',()=>({scheduleMetaPurchaseFromVerifiedCheckout:mocks.schedule}));
vi.mock('@/lib/ga4-purchase-server',()=>({scheduleGAPurchaseFromVerifiedCheckout:mocks.ga}));
import { POST } from '@/app/api/checkout/verify/route';
import { GET as cashfreeReturn } from '@/app/api/checkout/return/route';
const order = {id:'private-id',orderNumber:'KHF-ORD-2026-1',customerId:'owner',paymentStatus:'PAID',paymentMethod:'CASHFREE',total:449,items:[],payments:[],shipments:[]};
const request = () => new NextRequest('https://www.kamadhenuhoneyfarms.in/api/checkout/verify',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({orderNumber:order.orderNumber})});
beforeEach(()=>{vi.resetAllMocks();mocks.findFirst.mockResolvedValue(order);mocks.session.mockResolvedValue({id:'owner'});mocks.admin.mockReturnValue(null);mocks.verify.mockResolvedValue({outcome:'PAID',alreadyConfirmed:true,order});});
it('schedules backup from customer-owned verified full payment, including previously confirmed receipt',async()=>{
  const req=request();const res=await POST(req);expect(res.status).toBe(200);expect(mocks.schedule).toHaveBeenCalledWith(req,order.orderNumber,undefined);expect(mocks.ga).toHaveBeenCalledWith(req,order.orderNumber,undefined);
});
it('never schedules for admin-only verification, COD advance, or pending payment',async()=>{
  mocks.session.mockResolvedValue(null);mocks.admin.mockReturnValue({id:'admin'});
  expect((await POST(request())).status).toBe(200);expect(mocks.schedule).not.toHaveBeenCalled();expect(mocks.ga).not.toHaveBeenCalled();
  mocks.session.mockResolvedValue({id:'owner'});mocks.admin.mockReturnValue(null);
  mocks.verify.mockResolvedValue({outcome:'PAID',alreadyConfirmed:true,order:{...order,paymentMethod:'COD',paymentStatus:'COD_ADVANCE_PAID'}});
  expect((await POST(request())).status).toBe(200);expect(mocks.schedule).not.toHaveBeenCalled();expect(mocks.ga).not.toHaveBeenCalled();
  mocks.verify.mockResolvedValue({outcome:'PENDING',order,message:'pending'});
  expect((await POST(request())).status).toBe(202);expect(mocks.schedule).not.toHaveBeenCalled();expect(mocks.ga).not.toHaveBeenCalled();
});

it('schedules a verified customer return before redirecting, but not an admin-only return or pending payment',async()=>{
  const url='https://www.kamadhenuhoneyfarms.in/api/checkout/return?orderNumber='+order.orderNumber;
  const req=new NextRequest(url);
  const response=await cashfreeReturn(req);
  expect(response.status).toBe(302);expect(response.headers.get('location')).toContain('/order-confirmation');
  expect(mocks.ga).toHaveBeenCalledWith(req,order.orderNumber,'');
  mocks.ga.mockClear();mocks.session.mockResolvedValue(null);mocks.admin.mockReturnValue({id:'admin'});
  expect((await cashfreeReturn(new NextRequest(url))).status).toBe(302);expect(mocks.ga).not.toHaveBeenCalled();
  mocks.session.mockResolvedValue({id:'owner'});mocks.admin.mockReturnValue(null);
  mocks.verify.mockResolvedValue({outcome:'PENDING',order,message:'pending'});
  expect((await cashfreeReturn(new NextRequest(url))).status).toBe(302);expect(mocks.ga).not.toHaveBeenCalled();
});
