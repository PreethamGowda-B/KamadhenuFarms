import {describe,it,expect,vi,beforeAll} from 'vitest';
vi.mock('./prisma',()=>({prisma:{}}));
import {newRetailKey,hashRetailKey,sessionToken,readSession} from './retailer-auth';
beforeAll(()=>{process.env.JWT_SECRET='test-only-secret-12345678901234567890123456789'});
describe('retailer session',()=>{
 it('creates strong unique private access keys',()=>{const a=newRetailKey(),b=newRetailKey();expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);expect(a).not.toBe(b);expect(hashRetailKey(a)).toHaveLength(64)});
 it('authenticates a signed retailer session',()=>{const h=hashRetailKey(newRetailKey());expect(readSession(sessionToken('test-shop',h))).toMatchObject({shopId:'test-shop',secretHash:h})});
 it('rejects tampering and missing tokens',()=>{const t=sessionToken('shop',hashRetailKey(newRetailKey()));expect(readSession(t+'x')).toBeNull();expect(readSession('')).toBeNull();const [body,sig]=t.split('.');const decoded=JSON.parse(Buffer.from(body,'base64url').toString());decoded.shopId='different-shop';expect(readSession(Buffer.from(JSON.stringify(decoded)).toString('base64url')+'.'+sig)).toBeNull()});
 it('rejects expired sessions',()=>{vi.useFakeTimers();try{const t=sessionToken('shop',hashRetailKey(newRetailKey()));vi.advanceTimersByTime(8*60*60*1000+1000);expect(readSession(t)).toBeNull()}finally{vi.useRealTimers()}});
});
