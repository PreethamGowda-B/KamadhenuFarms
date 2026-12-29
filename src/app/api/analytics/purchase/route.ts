import { NextRequest, NextResponse } from 'next/server';
import { getAdminSessionFromRequestAsync } from '@/lib/auth';
import { getCashfreeConfig } from '@/lib/cashfree';
import { isDistributedSecurityConfigured } from '@/lib/distributedSecurity';
import { reportGAPurchase } from '@/lib/ga4-purchase-server';
import { MEASUREMENT_ID } from '@/lib/store-analytics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  return reportGAPurchase(req);
}

// Read-only admin diagnostic: never sends a test event or exposes credentials.
export async function GET(req: NextRequest) {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (!await getAdminSessionFromRequestAsync(req)) return NextResponse.json({ error: 'Administrator access required.' }, { status: 403, headers });
  const production = process.env.VERCEL_ENV === 'production';
  const liveCashfree = getCashfreeConfig().env === 'production';
  const secretConfigured = Boolean(process.env.GA4_MEASUREMENT_API_SECRET?.trim());
  return NextResponse.json({
    measurementId: MEASUREMENT_ID, production, liveCashfree, secretConfigured,
    distributedDeduplicationConfigured: isDistributedSecurityConfigured(),
    readyToAttemptDelivery: production && liveCashfree && secretConfigured,
    verification: 'Configuration presence only; confirm ingestion with a real consented purchase in GA4.'
  }, { headers });
}
