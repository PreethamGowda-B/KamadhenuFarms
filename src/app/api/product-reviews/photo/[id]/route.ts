import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { publishedReviewFilter } from '@/lib/product-reviews';
import { getAdminSessionFromRequestAsync } from '@/lib/auth';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-z0-9-]{10,64}$/i.test(id)) return new NextResponse(null, { status: 404 });
  try {
    const admin = await getAdminSessionFromRequestAsync(req);
    const row = await prisma.productReview.findFirst({ where: { id, ...(admin ? {} : publishedReviewFilter) }, select: { photo: true } });
    if (!row?.photo) return new NextResponse(null, { status: 404 });
    return new NextResponse(new Uint8Array(row.photo), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch { return new NextResponse(null, { status: 404 }); }
}
