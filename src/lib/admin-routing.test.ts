import {describe,it,expect,beforeAll} from 'vitest';
import {NextRequest} from 'next/server';
import {signJwt} from './auth';
import {middleware} from '@/middleware';
import {adminJson} from './admin-json';
beforeAll(()=>{process.env.JWT_SECRET='test-only-secret-12345678901234567890123456789'});
function request(path:string,auth=true,method='GET'){
 const headers:Record<string,string>={host:'admin.kamadhenuhoneyfarms.in'};
 if(auth)headers.cookie='khf_admin_token='+signJwt({email:'test@example.test',role:'ADMIN'});
 return new NextRequest('https://admin.kamadhenuhoneyfarms.in'+path,{headers,method});
}
describe('admin shared APIs',()=>{
 it.each([['/api/premium?view=admin','GET'],['/api/premium','POST'],['/api/product-reviews/photo/c123456789012345','GET'],['/api/shops','GET'],['/api/shops/reorders/due','GET'],['/api/shops/test-shop/orders','POST'],['/api/admin/shops/onboard','POST'],['/admin/shops/new','GET']])('allows authenticated %s',async(path,method)=>{
  const r=await middleware(request(path,true,method));expect(r.headers.get('x-middleware-next')).toBe('1');expect(r.headers.get('location')).toBeNull();
 });
 it('returns JSON 401 instead of login HTML to anonymous admin API',async()=>{
  const r=await middleware(request('/api/premium?view=admin',false));expect(r.status).toBe(401);expect(await r.json()).toMatchObject({success:false});
 });
 it('retains admin subdomain dashboard redirect for unrelated public routes',async()=>{
  const r=await middleware(request('/products'));expect(r.headers.get('location')).toContain('/dashboard');
 });
 it('does not alter public domain API routing',async()=>{
  const r=await middleware(new NextRequest('https://www.kamadhenuhoneyfarms.in/api/premium?view=stock',{headers:{host:'www.kamadhenuhoneyfarms.in'}}));expect(r.headers.get('x-middleware-next')).toBe('1');
 });
});
describe('admin JSON guard',()=>{
 it('reads valid JSON',async()=>expect(await adminJson(Response.json({ok:true}))).toEqual({ok:true}));
 it('rejects HTML',async()=>expect(adminJson(new Response('<!DOCTYPE html>',{headers:{'content-type':'text/html'}}))).rejects.toThrow(/page instead of data/));
 it('shows API errors',async()=>expect(adminJson(Response.json({message:'Migration required'},{status:503}))).rejects.toThrow('Migration required'));
});
