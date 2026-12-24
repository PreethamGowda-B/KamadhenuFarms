import { after } from 'next/server';
import { pilotAllowed } from '@/lib/kmd-ai/policy';
import { parseYCloud, verifyYCloud } from '@/lib/kmd-ai/ycloud';
import { activeProvider, processMessage, receive, updateYCloudDelivery } from '@/lib/kmd-ai/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = Buffer.from(await request.arrayBuffer());
  if (body.length > 256_000) return new Response('Payload too large', { status: 413 });
  if (!verifyYCloud(body, request.headers.get('ycloud-signature'), process.env.KMD_AI_YCLOUD_WEBHOOK_SECRET)) return new Response('Forbidden', { status: 403 });
  let payload: unknown;
  try { payload = JSON.parse(body.toString('utf8')); } catch { return new Response('Bad JSON', { status: 400 }); }
  if (activeProvider() !== 'ycloud') return new Response('OK');
  try {
    const message = parseYCloud(payload, process.env.KMD_AI_YCLOUD_PHONE ?? '', pilotAllowed);
    if (message) {
      await receive(message);
      after(async () => { try { await processMessage(message.id, 'ycloud'); } catch { console.error('KMD AI YCloud job failed'); } });
    } else {
      await updateYCloudDelivery(payload);
    }
    return new Response('OK');
  } catch { return new Response('Temporary failure', { status: 503 }); }
}
