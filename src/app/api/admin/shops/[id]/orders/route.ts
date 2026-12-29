import type { NextRequest } from 'next/server';
import { POST as requestWholesaleOrder } from '@/app/api/shops/[id]/orders/route';

// Historical API path must not bypass the same catalogue or delivery/collection workflow.
export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return requestWholesaleOrder(req, context);
}
