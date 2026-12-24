import { createHmac, timingSafeEqual } from 'node:crypto';

export const SHOP_URL = 'https://www.kamadhenuhoneyfarms.in/';
export const MAX_MONTHLY_REQUESTS = 1000;
export const SAFE_WINDOW_MS = 23 * 60 * 60 * 1000;
export function monthKey(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit' }).format(now);
}
export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
export function validSignature(body: Buffer, signature: string | null, secret: string | undefined) {
  return !!secret && !!signature && /^sha256=[a-f0-9]{64}$/.test(signature) &&
    safeEqual(signature, 'sha256=' + createHmac('sha256', secret).update(body).digest('hex'));
}
export function inWindow(received: Date, now = Date.now()) {
  const elapsed = now - received.getTime();
  return elapsed >= -60_000 && elapsed < SAFE_WINDOW_MS;
}
export function pilotAllowed(phone: string, list = process.env.KMD_AI_TEST_NUMBERS ?? '') {
  return /^\d{7,15}$/.test(phone) && list.split(',').map(n => n.trim()).includes(phone);
}
export function redact(text: string) {
  return text.replace(/[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}/g, '[email]').replace(/\+?\d[\d .()-]{6,}\d/g, '[number]').slice(0, 1200);
}
export interface Incoming { id: string; phone: string; text: string; receivedAt: Date }
type Dict = Record<string, unknown>;
const obj = (x: unknown): Dict => x && typeof x === 'object' ? x as Dict : {};
const arr = (x: unknown): unknown[] => Array.isArray(x) ? x : [];
export function parseIncoming(value: unknown, phoneId: string, allowed: (phone: string) => boolean): Incoming[] {
  const root = obj(value);
  if (root.object !== 'whatsapp_business_account' || !phoneId) return [];
  const result: Incoming[] = [];
  for (const entry of arr(root.entry)) for (const change of arr(obj(entry).changes)) {
    if (obj(change).field !== 'messages') continue;
    const data = obj(obj(change).value);
    if (obj(data.metadata).phone_number_id !== phoneId) continue;
    for (const item of arr(data.messages)) {
      const m = obj(item);
      if (typeof m.id !== 'string' || m.id.length > 300 || typeof m.from !== 'string' || !allowed(m.from) ||
        typeof m.timestamp !== 'string' || !/^\d{10}$/.test(m.timestamp)) continue;
      const receivedAt = new Date(Number(m.timestamp) * 1000);
      if (!inWindow(receivedAt)) continue;
      const body = obj(m.text).body;
      if (m.type !== 'text' || typeof body !== 'string' || !body.trim()) continue;
      result.push({ id: m.id, phone: m.from, text: redact(body), receivedAt });
    }
  }
  return result;
}
