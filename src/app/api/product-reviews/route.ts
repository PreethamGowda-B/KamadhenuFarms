import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCustomerSessionFromRequest } from '@/lib/customerAuth';
import { checkRateLimitDistributed } from '@/lib/auth';
import { merchantOffers } from '@/lib/merchant-catalog';
import { verifiedOrderFilter } from '@/lib/product-reviews';
import { REVIEW_MAX_PHOTO_BYTES, validReview, reviewAuthor } from '@/lib/review-policy';
import sharp from 'sharp';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const reply = (data: object, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
function sameOrigin(req: NextRequest) {
  const origin = req.headers.get('origin');
  return !!origin && (origin === 'https://www.kamadhenuhoneyfarms.in' || origin === 'https://kamadhenuhoneyfarms.in' || (process.env.NODE_ENV !== 'production' && origin === req.nextUrl.origin));
}

export async function GET(req: NextRequest) {
  const session = await getCustomerSessionFromRequest(req);
  if (!session) return reply({ message: 'Open My Orders and sign in to review your delivered purchases.' }, 401);
  try {
    const [items, reviews] = await Promise.all([
      prisma.orderItem.findMany({ where: { order: { is: { ...verifiedOrderFilter.order.is, customerId: session.id } } }, select: { productId: true, weightVariant: true } }),
      prisma.productReview.findMany({ where: { customerId: session.id }, select: { productId: true, size: true, status: true } }),
    ]);
    const eligibility = merchantOffers([]).filter(o => items.some(i => i.productId === o.productId && i.weightVariant === o.size))
      .map(o => ({ id: o.productId, size: o.size, title: o.title, path: o.path, status: reviews.find(r => r.productId === o.productId && r.size === o.size)?.status ?? null }));
    return reply({ success: true, eligibility, author: reviewAuthor(session.name) });
  } catch { return reply({ message: 'Reviews are temporarily unavailable.' }, 503); }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return reply({ message: 'Invalid request origin.' }, 403);
  const session = await getCustomerSessionFromRequest(req);
  if (!session) return reply({ message: 'Sign in through My Orders first.' }, 401);
  if (!(await checkRateLimitDistributed('product-review:' + session.id, 8, 15 * 60_000)).allowed) return reply({ message: 'Please wait before trying again.' }, 429);
  const length = Number(req.headers.get('content-length') || 0);
  if (length > REVIEW_MAX_PHOTO_BYTES + 20_000) return reply({ message: 'Photo is too large.' }, 413);
  try {
    const form = await req.formData();
    const productId = form.get('productId'), size = form.get('size');
    const rating = Number(form.get('rating')), comment = form.get('comment');
    if (typeof productId !== 'string' || typeof size !== 'string' || !merchantOffers([]).some(o => o.productId === productId && o.size === size) || !validReview(rating, comment) || typeof comment !== 'string') return reply({ message: 'Please choose 1–5 stars and a comment of 10–1500 characters.' }, 400);
    const item = await prisma.orderItem.findFirst({ where: { productId, weightVariant: size, order: { is: { ...verifiedOrderFilter.order.is, customerId: session.id } } }, select: { id: true } });
    if (!item) return reply({ message: 'Only delivered, fully paid purchases can be reviewed.' }, 403);
    const upload = form.get('photo');
    let photo: Buffer | undefined;
    if (upload instanceof File && upload.size > 0) {
      if (upload.size > REVIEW_MAX_PHOTO_BYTES || !['image/jpeg','image/png','image/webp'].includes(upload.type)) return reply({ message: 'Choose a JPEG, PNG or WebP photo under 500 KB.' }, 400);
      try {
        const input = Buffer.from(await upload.arrayBuffer());
        const image = sharp(input, { limitInputPixels: 12_000_000, failOn: 'error' });
        const metadata = await image.metadata();
        if (!metadata.format || !['jpeg','png','webp'].includes(metadata.format) || (metadata.pages || 1) > 1) throw new Error('format');
        photo = await image.rotate().resize(900, 900, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
        if (photo.length > REVIEW_MAX_PHOTO_BYTES) throw new Error('size');
      } catch { return reply({ message: 'Unable to process this photo. Choose another.' }, 400); }
    }
    await prisma.productReview.create({ data: { customerId: session.id, orderItemId: item.id, productId, size, author: reviewAuthor(session.name), rating, comment: comment.trim(), photo, status: 'PENDING' }, select: { id: true } });
    return reply({ success: true, message: 'Thank you! Your review is awaiting moderation.' }, 201);
  } catch (e) {
    if (typeof e === 'object' && e && 'code' in e && e.code === 'P2002') return reply({ message: 'You have already reviewed this product size.' }, 409);
    return reply({ message: 'Could not submit the review. Please try again later.' }, 503);
  }
}
