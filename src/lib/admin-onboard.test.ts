import {beforeAll,describe,it,expect,vi} from 'vitest';
import {NextRequest,NextResponse} from 'next/server';
import {signJwt} from './auth';
const mocks=vi.hoisted(()=>({create:vi.fn(),upload:vi.fn()}));
vi.mock('@/app/api/shops/route',()=>({POST:mocks.create}));
vi.mock('@/app/api/upload/route',()=>({POST:mocks.upload}));
import {GET,POST} from '@/app/api/admin/shops/onboard/route';
import {POST as upload} from '@/app/api/admin/shops/onboard/upload/route';
beforeAll(()=>{process.env.JWT_SECRET='test-only-secret-12345678901234567890123456789';mocks.create.mockResolvedValue(NextResponse.json({success:true}));mocks.upload.mockResolvedValue(NextResponse.json({success:true}));});
function req(auth:boolean,method='POST',origin='https://admin.kamadhenuhoneyfarms.in'){
 const headers:Record<string,string>={host:'admin.kamadhenuhoneyfarms.in',origin};
 if(auth)headers.cookie='khf_admin_token='+signJwt({email:'test@example.test',role:'ADMIN'});
 return new NextRequest('https://admin.kamadhenuhoneyfarms.in/api/admin/shops/onboard',{headers,method});
}
describe('admin-only onboarding wrappers',()=>{
 it('returns only admin identity to an authenticated administrator',async()=>{const res=await GET(req(true,'GET'));expect(await res.json()).toMatchObject({success:true,salesperson:{id:'ADMIN'}})});
 it('rejects unauthenticated session and create/upload',async()=>{expect((await GET(req(false,'GET'))).status).toBe(401);expect((await POST(req(false))).status).toBe(401);expect((await upload(req(false))).status).toBe(401)});
 it('rejects cross-origin mutations',async()=>{expect((await POST(req(true,'POST','https://example.test'))).status).toBe(403);expect((await upload(req(true,'POST','https://example.test'))).status).toBe(403)});
 it('delegates authorized requests to unchanged persistence/upload handler',async()=>{const a=req(true),b=req(true);expect((await POST(a)).status).toBe(200);expect((await upload(b)).status).toBe(200);expect(mocks.create).toHaveBeenCalledWith(a);expect(mocks.upload).toHaveBeenCalledWith(b)});
});
