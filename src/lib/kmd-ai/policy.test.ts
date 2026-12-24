import { describe, expect, it } from 'vitest';
import { createHmac } from 'node:crypto';
import { inWindow, parseIncoming, pilotAllowed, redact, validSignature } from './policy';
describe('KMD AI pilot policies', () => {
  it('verifies exact signed bytes and rejects missing secrets and tampering', () => {
    const payload = Buffer.from('{"hello":true}');
    const signature = 'sha256=' + createHmac('sha256', 'test-secret').update(payload).digest('hex');
    expect(validSignature(payload, signature, 'test-secret')).toBe(true);
    expect(validSignature(payload, signature, undefined)).toBe(false);
    expect(validSignature(Buffer.from('{}'), signature, 'test-secret')).toBe(false);
  });
  it('fails closed on empty test allowlist and enforces a safety margin on 24h window', () => {
    expect(pilotAllowed('919123456789', '')).toBe(false);
    expect(pilotAllowed('919123456789', '919123456789')).toBe(true);
    expect(inWindow(new Date(Date.now() - 24*3600*1000))).toBe(false);
    expect(inWindow(new Date())).toBe(true);
  });
  it('ignores wrong phone ID, status events, non-allowlisted senders and stale events', () => {
    const text = { id: 'wamid.test', type: 'text', from: '919123456789', timestamp: String(Math.floor(Date.now()/1000)), text: {body:'Hello'} };
    const payload = { object:'whatsapp_business_account', entry:[{changes:[{field:'messages',value:{metadata:{phone_number_id:'123'},messages:[text,{...text,id:'bad',from:'919000000000'},{...text,id:'old',timestamp:'1000000000'},{...text,id:'image',type:'image'}],statuses:[{}]}}]}]};
    const allow = (n:string)=>pilotAllowed(n,'919123456789');
    expect(parseIncoming(payload,'123',allow)).toHaveLength(1);
    expect(parseIncoming(payload,'456',allow)).toHaveLength(0);
  });
  it('redacts common contact info before provider access', () => {
    expect(redact('Email foo@example.com or call +91 9123456789')).toBe('Email [email] or call [number]');
  });
});
