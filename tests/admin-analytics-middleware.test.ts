import { createHmac } from 'node:crypto';
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/lib/distributedSecurity', () => ({ isAdminJtiRevokedDistributed: async () => false }));
import { middleware } from '@/middleware';

const secret = 'test-only-admin-session-secret-at-least-32-characters';
const adminHost = 'https://admin.kamadhenuhoneyfarms.in';
const shopHost = 'https://www.kamadhenuhoneyfarms.in';
const path = '/api/analytics/purchase';

function token(role = 'ADMIN') {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ role, jti: 'fixture', exp: Math.floor(Date.now() / 1000) + 300 })).toString('base64url');
  return header + '.' + payload + '.' + createHmac('sha256', secret).update(header + '.' + payload).digest('base64url');
}
function request(host: string, method = 'GET', session?: string) {
  return new NextRequest(host + path, {
    method, headers: session ? { cookie: 'khf_admin_token=' + session } : {},
  });
}
beforeEach(() => vi.stubEnv('JWT_SECRET', secret));
afterEach(() => vi.unstubAllEnvs());
describe('admin portal purchase diagnostics routing', () => {
  it('allows a valid admin session to reach read-only diagnostics', async () => {
    const res = await middleware(request(adminHost, 'GET', token()));
    expect(res.headers.get('x-middleware-next')).toBe('1');
    expect(res.headers.get('location')).toBeNull();
  });
  it('rejects visitors, invalid tokens and non-admin sessions with JSON', async () => {
    for (const session of [undefined, 'invalid', token('SALES_EXECUTIVE')]) {
      const res = await middleware(request(adminHost, 'GET', session));
      expect(res.status).toBe(401);
      expect(await res.json()).toMatchObject({ success: false });
    }
  });
  it('leaves storefront purchase delivery unchanged and does not enable POST on the admin host', async () => {
    const publicRes = await middleware(request(shopHost, 'POST'));
    expect(publicRes.headers.get('x-middleware-next')).toBe('1');
    const adminRes = await middleware(request(adminHost, 'POST', token()));
    expect(adminRes.headers.get('location')).toBe(adminHost + '/dashboard');
  });
});
