import { describe,it,expect,vi,beforeEach,afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eligible, netGrams, salesSummary, fieldAuthorizationStatus, authorizationStatus } from '@/lib/agentPolicy';
import { referringAgent } from '@/lib/agentSales';
import { POST } from '@/app/api/sales/login/route';
import { getSalesSessionFromRequest, SALES_COOKIE_NAME } from '@/lib/salesAuth';
import { GET } from '@/app/r/[code]/route';

const mock=vi.hoisted(()=>({agent:vi.fn(),portal:vi.fn(),update:vi.fn(),send:vi.fn()}));
vi.mock('@/lib/prisma',()=>({prisma:{application:{findUnique:mock.agent},salesPortal:{findUnique:mock.portal,updateMany:mock.update}}}));
vi.mock('@/lib/email',()=>({sendEmail:mock.send}));
vi.mock('@/lib/auth',()=>({getJwtSecret:()=> 'a'.repeat(48),getClientIp:()=> '127.0.0.1',checkRateLimitDistributed:async()=>({allowed:true})}));

const agent={id:'one',email:'agent@example.com',applicationNo:'KHF-2026-001',fullName:'Demo',
  mobileNumber:'9000000000',whatsAppNumber:'9000000000',status:'HIRED' as const,isAuthActive:true,
  authValidFrom:null,authValidUntil:null,salesPortal:{enabled:true,version:1}};
const host='localhost:3000';
const login=(code?:string)=>POST(new NextRequest('http://'+host+'/api/sales/login',{method:'POST',
  headers:{host,origin:'http://'+host},body:JSON.stringify({identifier:agent.applicationNo,code})}));

describe('Sales portal',()=>{
  beforeEach(()=>{
    vi.resetAllMocks();
    vi.stubEnv('SMTP_USER','fixture');vi.stubEnv('SMTP_PASS','fixture');
    mock.agent.mockResolvedValue(agent);
    mock.portal.mockResolvedValue({agent,agentId:agent.id,enabled:true});
    mock.send.mockResolvedValue({success:true});
  });
  afterEach(()=>{vi.unstubAllEnvs();});
  it('requires an email challenge and consumes a valid code just once',async()=>{
    let digest:string|null=null;
    mock.update.mockImplementation(async ({where,data})=>{
      if(where.challenge && where.challenge!==digest)return {count:0};
      if('challenge' in data)digest=data.challenge;
      return {count:1};
    });
    const start=await login();
    expect(await start.json()).toEqual({pending:true,success:true});
    expect(start.headers.has('set-cookie')).toBe(false);
    const sent=mock.send.mock.calls[0][0];
    expect(sent.to).toBe(agent.email);
    const code=sent.html.match(/\d{6}/)[0];
    expect(digest).not.toBe(code);
    expect((await login('000000')).status).toBe(401);
    const ok=await login(code);
    const token=ok.cookies.get(SALES_COOKIE_NAME);
    expect(token?.httpOnly).toBe(true);
    expect((await login(code)).status).toBe(401);
    const request=new NextRequest('http://'+host,{headers:{cookie:SALES_COOKIE_NAME+'='+token?.value}});
    expect((await getSalesSessionFromRequest(request))?.id).toBe('one');
    mock.agent.mockResolvedValue({...agent,salesPortal:{enabled:true,version:2}});
    expect(await getSalesSessionFromRequest(request)).toBeNull();
  });
  it('authorizes selected agents only after sales access is enabled',async()=>{
    const selected={...agent,status:'SELECTED' as const};
    mock.agent.mockResolvedValue(selected);
    mock.update.mockResolvedValue({count:1});
    expect(fieldAuthorizationStatus(selected)).toBe('active');
    expect(fieldAuthorizationStatus({...selected,salesPortal:{enabled:false}})).toBe('not-enabled');
    expect(await (await login()).json()).toEqual({pending:true,success:true});
    expect(mock.send).toHaveBeenCalledWith(expect.objectContaining({to:agent.email}));
    expect(fieldAuthorizationStatus({...selected,status:'REJECTED'})).toBe('not-selected');
    expect(fieldAuthorizationStatus({...selected,isAuthActive:false})).toBe('revoked');
    const now=new Date('2026-12-29T10:00:00Z');
    expect(authorizationStatus({...selected,authValidFrom:'2026-12-30'},now)).toBe('not-started');
    expect(authorizationStatus({...selected,authValidUntil:'2026-12-28'},now)).toBe('expired');
    expect(authorizationStatus({...selected,authValidUntil:'2026-02-30'},now)).toBe('invalid-dates');
    expect(fieldAuthorizationStatus({...agent,salesPortal:{enabled:false}})).toBe('active');
  });
  it('does not issue codes for disabled accounts or issue sessions without email delivery',async()=>{
    mock.agent.mockResolvedValueOnce({...agent,salesPortal:{enabled:false}});
    expect((await login()).headers.has('set-cookie')).toBe(false);
    expect(mock.send).not.toHaveBeenCalled();
    vi.stubEnv('SMTP_PASS','');
    expect((await login()).status).toBe(503);
  });
  it('checks authorization through the end date in India',()=>{
    const now=new Date('2027-01-01T18:31:00Z');
    expect(eligible({...agent,authValidUntil:'2027-01-01'},now)).toBe(false);
    expect(eligible({...agent,authValidFrom:'2027-01-02'},now)).toBe(true);
    expect(eligible({...agent,status:'EXITED'})).toBe(false);
  });
  it('redirects shared links to the storefront and ignores self-referrals and suspended referrers',async()=>{
    const code='a'.repeat(32);
    const res=await GET(new NextRequest('https://example.com/r/'+code),{params:Promise.resolve({code})});
    expect(res.headers.get('location')).toBe('https://example.com/');
    expect(res.cookies.get('khf_sales_link')?.httpOnly).toBe(true);
    expect(await referringAgent(code,'8000000000','other@example.com')).toBe('one');
    expect(await referringAgent(code,agent.mobileNumber,'other@example.com')).toBeNull();
    expect(await referringAgent(code,'8000000000',agent.email)).toBeNull();
    mock.portal.mockResolvedValue({...agent.salesPortal,enabled:false,agent,agentId:'one'});
    expect(await referringAgent(code,'8000000000','other@example.com')).toBeNull();
  });
  it('uses net grams, historical rates, India dates and final payment status across channels',()=>{
    const date=new Date('2026-12-31T19:00:00Z');
    const grams=netGrams([{quantity:2,weightVariant:'250g'},{quantity:1,weightVariant:'1kg'}]);
    expect(grams).toBe(1500);
    const sale={key:'A',date,number:'N',value:800,channel:'online' as const,grams,payment:'PAID',delivery:'DELIVERED'};
    const result=salesSummary([sale,{...sale,channel:'field',key:'B',payment:'FULLY_PAID'},
      {...sale,key:'C',payment:'COD_ADVANCE_PAID'},{...sale,key:'D',delivery:'RETURNED'},
      {...sale,key:'E',payment:'REFUNDED'},{...sale,key:'F',delivery:'CANCELLED'}],
      [{startsAt:new Date(0),onlinePaise:5000,fieldPaise:10000},{startsAt:new Date('2027-01-01'),onlinePaise:20000,fieldPaise:20000}],
      [{saleKey:'B',paidAt:null,amountPaise:15000}],new Date('2027-01-01T02:00Z'));
    expect(result).toMatchObject({daily:3,monthly:3,earned:22500,approved:15000,paid:0,online:800,field:800});
  });
});

