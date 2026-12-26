import { NextRequest } from 'next/server';
import { reportMetaPurchase } from '@/lib/meta-purchase-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  return reportMetaPurchase(req);
}
