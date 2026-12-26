import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getAdminSessionFromRequestAsync } from '@/lib/auth';
import { verifiedOrderFilter } from '@/lib/product-reviews';

export const dynamic = 'force-dynamic';
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function GET(req: NextRequest) {
  if (!await getAdminSessionFromRequestAsync(req)) return reply({ message: 'Admin authorization required.' }, 403);
  try {
    const status = req.nextUrl.searchParams.get('status') || 'PENDING';
    if (!['PENDING','PUBLISHED','HIDDEN'].includes(status)) return reply({ message: 'Invalid status.' }, 400);
    const reviews = await prisma.productReview.findMany({ where: { status }, take: 100, orderBy: { createdAt: 'desc' }, select: { id: true, author: true, rating: true, comment: true, productId: true, size: true, status: true, createdAt: true } });
    const photoRows = await prisma.productReview.findMany({ where: { id: { in: reviews.map(r => r.id) }, NOT: { photo: null } }, select: { id: true } });
    const photos = new Set(photoRows.map(r => r.id));
    return reply({ reviews: reviews.map(r => ({ ...r, hasPhoto: photos.has(r.id) })) });
  } catch { return reply({ message: 'Reviews are temporarily unavailable.' }, 503); }
}
export async function PATCH(req: NextRequest) {
  if (!await getAdminSessionFromRequestAsync(req)) return reply({ message: 'Admin authorization required.' }, 403);
  const origin = req.headers.get('origin');
  if (!origin || !['https://admin.kamadhenuhoneyfarms.in','https://www.kamadhenuhoneyfarms.in','https://kamadhenuhoneyfarms.in'].includes(origin) && !(process.env.NODE_ENV !== 'production' && origin === req.nextUrl.origin)) return reply({ message: 'Invalid origin.' }, 403);
  try {
    const body = await req.json();
    if (typeof body.id !== 'string' || !['PUBLISHED','HIDDEN'].includes(body.status)) return reply({ message: 'Invalid moderation action.' }, 400);
    const result = await prisma.productReview.updateMany({ where: { id: body.id, ...(body.status === 'PUBLISHED' ? { orderItem: { is: verifiedOrderFilter } } : {}) }, data: { status: body.status } });
    return result.count ? reply({ success: true }) : reply({ message: 'Review not found or purchase is no longer eligible.' }, 404);
  } catch { return reply({ message: 'Failed to update review.' }, 503); }
}
