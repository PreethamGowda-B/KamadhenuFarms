import { describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';
import { parseYCloud, verifyYCloud, ycloudSendBody, sendYCloud } from './ycloud';
const now = 1766580000000;
const business = '+919000000001';
const tester = '+919000000002';
const body = { apiVersion: 'v2', type: 'whatsapp.inbound_message.received', whatsappInboundMessage: { id: 'test-id', from: tester, to: business, sendTime: new Date(now).toISOString(), type: 'text', text: { body: 'Hello' } } };
const allow = (n: string) => n === tester.slice(1);
describe('YCloud pilot', () => {
  it('authenticates the raw body and rejects stale, missing or modified signatures', () => {
    const raw = Buffer.from(JSON.stringify(body));
    const time = String(now / 1000);
    const hash = createHmac('sha256', 'test').update(time + '.').update(raw).digest('hex');
    const header = `t=${time},s=${hash}`;
    expect(verifyYCloud(raw, header, 'test', now)).toBe(true);
    expect(verifyYCloud(raw, header, 'test', now + 301000)).toBe(false);
    expect(verifyYCloud(raw, header, undefined, now)).toBe(false);
    expect(verifyYCloud(Buffer.from('{}'), header, 'test', now)).toBe(false);
  });
  it('only accepts allowlisted individual text to the configured business, never echo or history events', () => {
    expect(parseYCloud(body, business, allow, now)).toMatchObject({ id: 'ycloud:test-id', phone: tester.slice(1), text: 'Hello' });
    const changed = (patch: object) => ({ ...body, whatsappInboundMessage: {...body.whatsappInboundMessage, ...patch} });
    for (const patch of [{ from: '+919000000003' }, { to: '+919000000003' }, { from: business }, { groupId: 'group' }, { type: 'image' }, { sendTime: '2020-01-01T00:00:00Z' }, {sendTime:'bad'}]) expect(parseYCloud(changed(patch), business, allow, now)).toBeNull();
    for (const type of ['whatsapp.smb.message.echoes', 'whatsapp.smb.history', 'whatsapp.message.updated']) expect(parseYCloud({...body, type}, business, allow, now)).toBeNull();
  });
  it('uses only the configured sender and does not retry or treat accepted as delivered', async () => {
    expect(ycloudSendBody(business, tester.slice(1), 'Hi')).toEqual({ from: business, to: tester, type: 'text', text: { body: 'Hi' } });
    expect(() => ycloudSendBody(business, business.slice(1), 'Hi')).toThrow();
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({id:'send-id',from:business,to:tester,status:'accepted'})));
    vi.stubGlobal('fetch', fetchMock);
    try {
      expect(await sendYCloud(business, tester.slice(1), 'Hi', 'test-key')).toEqual({ status:'ACCEPTED', sentId:'send-id' });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(JSON.parse(fetchMock.mock.calls[0][1].body).from).toBe(business);
    } finally { vi.unstubAllGlobals(); }
  });
});
