import { NextRequest, NextResponse } from 'next/server';
import { getAdminSessionFromRequestAsync } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { configured, settings } from '@/lib/kmd-ai/service';
import { MAX_MONTHLY_REQUESTS, monthKey, pilotAllowed } from '@/lib/kmd-ai/policy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const reply = (value: unknown, status = 200) => NextResponse.json(value, { status, headers: { 'Cache-Control': 'no-store' } });
export async function GET(req: NextRequest) {
  if (!await getAdminSessionFromRequestAsync(req)) return reply({ error: 'Unauthorized' }, 403);
  try {
    const [config, usage, messages, conversations] = await Promise.all([
      settings(), prisma.kmdAiUsage.findUnique({ where: { month: monthKey() } }),
      prisma.kmdAiMessage.findMany({ orderBy: { receivedAt: 'desc' }, take: 50 }),
      prisma.kmdAiConversation.findMany({ orderBy: { updatedAt: 'desc' }, take: 50 }),
    ]);
    return reply({ config, attempted: usage?.attempted ?? 0, messages, conversations, configured: configured(), environmentEnabled: process.env.KMD_AI_ENABLE === 'true' });
  } catch { return reply({ error: 'KMD AI database unavailable; run the reviewed schema migration first.' }, 503); }
}
export async function POST(req: NextRequest) {
  if (!await getAdminSessionFromRequestAsync(req)) return reply({ error: 'Unauthorized' }, 403);
  // Require a same-origin browser request with JSON (CSRF defense).
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!origin || !host || !req.headers.get('content-type')?.startsWith('application/json')) return reply({ error: 'Invalid origin or content type' }, 403);
  try {
    if (new URL(origin).host !== host || (process.env.NODE_ENV === 'production' && new URL(origin).protocol !== 'https:')) return reply({ error: 'Invalid origin' }, 403);
    const body = await req.json();
    if (body.action === 'pause') {
      if (typeof body.phone !== 'string' || !pilotAllowed(body.phone) || typeof body.paused !== 'boolean') return reply({ error: 'Invalid test conversation' }, 400);
      await prisma.kmdAiConversation.update({ where: { phone: body.phone }, data: { paused: body.paused } });
    } else if (body.action === 'settings') {
      if (typeof body.enabled !== 'boolean' || typeof body.knowledge !== 'string' || body.knowledge.length > 4000 ||
        !Number.isInteger(body.monthlyLimit) || body.monthlyLimit < 0 || body.monthlyLimit > MAX_MONTHLY_REQUESTS) return reply({ error: 'Invalid settings' }, 400);
      if (body.enabled && (!configured() || process.env.KMD_AI_ENABLE !== 'true')) return reply({ error: 'Configure test credentials and environment opt-in before enabling' }, 409);
      await prisma.kmdAiSettings.upsert({ where: { id: 'default' }, create: { enabled: body.enabled, knowledge: body.knowledge, monthlyLimit: body.monthlyLimit },
        update: { enabled: body.enabled, knowledge: body.knowledge, monthlyLimit: body.monthlyLimit } });
    } else return reply({ error: 'Unknown action' }, 400);
    return reply({ success: true });
  } catch { return reply({ error: 'Unable to save KMD AI settings' }, 500); }
}
