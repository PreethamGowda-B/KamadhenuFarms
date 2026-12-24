import { createHmac } from 'node:crypto';
import { inWindow, redact, safeEqual, type Incoming } from './policy';

const record = (x: unknown): Record<string, unknown> => x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : {};
export const e164 = (x: unknown): string | null => typeof x === 'string' && /^\+[1-9]\d{6,14}$/.test(x) ? x : null;

export function verifyYCloud(body: Buffer, header: string | null, secret: string | undefined, now = Date.now()) {
  if (!secret || !header) return false;
  const match = /^t=(\d{10}),\s*s=([a-f0-9]{64})$/i.exec(header.trim());
  if (!match || Math.abs(now - Number(match[1]) * 1000) > 5 * 60_000) return false;
  const expected = createHmac('sha256', secret).update(match[1] + '.').update(body).digest('hex');
  return safeEqual(match[2].toLowerCase(), expected);
}

export function parseYCloud(value: unknown, businessNumber: string, allowed: (phone: string) => boolean, now = Date.now()): Incoming | null {
  const event = record(value);
  if (event.apiVersion !== 'v2' || event.type !== 'whatsapp.inbound_message.received' || !e164(businessNumber)) return null;
  const m = record(event.whatsappInboundMessage);
  const from = e164(m.from);
  if (!from || from === businessNumber || !allowed(from.slice(1)) || m.to !== businessNumber || m.groupId || m.type !== 'text' ||
      typeof m.id !== 'string' || !m.id || m.id.length > 280 || typeof m.sendTime !== 'string') return null;
  const text = record(m.text).body;
  const receivedAt = new Date(m.sendTime);
  if (typeof text !== 'string' || !text.trim() || !inWindow(receivedAt, now)) return null;
  return { id: 'ycloud:' + m.id, phone: from.slice(1), text: redact(text), receivedAt };
}

export function ycloudSendBody(businessNumber: string, phone: string, reply: string) {
  if (!e164(businessNumber) || !e164('+' + phone) || businessNumber === '+' + phone) throw new Error('Invalid sender or recipient');
  return { from: businessNumber, to: '+' + phone, type: 'text', text: { body: reply } };
}

export async function sendYCloud(businessNumber: string, phone: string, reply: string, key: string) {
  const res = await fetch('https://api.ycloud.com/v2/whatsapp/messages/sendDirectly', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-API-Key': key },
    body: JSON.stringify(ycloudSendBody(businessNumber, phone, reply)), signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) return { status: 'SEND_FAILED' } as const;
  const data = record(await res.json());
  if (typeof data.id !== 'string' || !data.id || data.from !== businessNumber || data.to !== '+' + phone) return { status: 'SEND_UNKNOWN' } as const;
  if (data.status === 'failed' || data.status === 'expired') return { status: 'SEND_FAILED' } as const;
  if (['accepted', 'sent', 'delivered', 'read'].includes(String(data.status))) return { status: data.status === 'accepted' ? 'ACCEPTED' : 'SENT', sentId: data.id } as const;
  return { status: 'SEND_UNKNOWN' } as const;
}
