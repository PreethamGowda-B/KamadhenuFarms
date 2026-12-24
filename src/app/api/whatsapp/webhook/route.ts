import { after } from 'next/server';
import { parseIncoming, pilotAllowed, safeEqual, validSignature } from '@/lib/kmd-ai/policy';
import { activeProvider, processMessage, receive } from '@/lib/kmd-ai/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const secret = process.env.KMD_AI_VERIFY_TOKEN;
  const challenge = params.get('hub.challenge');
  if (secret && params.get('hub.mode') === 'subscribe' && challenge && challenge.length <= 256 &&
      safeEqual(params.get('hub.verify_token') ?? '', secret)) return new Response(challenge);
  return new Response('Forbidden', { status: 403 });
}
export async function POST(request: Request) {
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > 256_000) return new Response('Payload too large', { status: 413 });
  if (!validSignature(body, request.headers.get('x-hub-signature-256'), process.env.KMD_AI_APP_SECRET)) return new Response('Forbidden', { status: 403 });
  let payload: unknown;
  try { payload = JSON.parse(body.toString('utf8')); } catch { return new Response('Bad JSON', { status: 400 }); }
  if (activeProvider() !== 'meta') return new Response('OK');
  const messages = parseIncoming(payload, process.env.KMD_AI_PHONE_ID ?? '', phone => pilotAllowed(phone));
  try {
    const jobs: string[] = [];
    for (const message of messages) {
      await receive(message); jobs.push(message.id);
    }
    if (jobs.length) after(async () => {
      for (const id of jobs) {
        try { await processMessage(id); } catch { console.error('KMD AI pilot job failed'); }
      }
    });
    return new Response('OK');
  } catch { return new Response('Temporary failure', { status: 503 }); }
}
