import { prisma } from './prisma';
import { PAID_REVIEW_STATUSES } from './review-policy';

export const verifiedOrderFilter = { order: { is: { orderStatus: 'DELIVERED' as const, paymentStatus: { in: [...PAID_REVIEW_STATUSES] } } } };
export const publishedReviewFilter = { status: 'PUBLISHED', orderItem: { is: verifiedOrderFilter } };
export type PublicProductReview = { id: string; author: string; rating: number; comment: string; date: string; hasPhoto: boolean };
export type ProductReviewData = { reviews: PublicProductReview[]; count: number; average: number | null };
export async function readProductReviews(productId: string, size: string): Promise<ProductReviewData> {
  const where = { ...publishedReviewFilter, productId, size };
  // Read totals from all qualifying reviews; display a bounded recent list.
  const [stats, rows] = await prisma.$transaction([
    prisma.productReview.aggregate({ where, _avg: { rating: true }, _count: { _all: true } }),
    prisma.productReview.findMany({ where, orderBy: { createdAt: 'desc' }, take: 30,
      select: { id: true, author: true, rating: true, comment: true, createdAt: true } }),
  ]);
  const photoRows = await prisma.productReview.findMany({ where: { ...where, id: { in: rows.map(r => r.id) }, NOT: { photo: null } }, select: { id: true } });
  const photos = new Set(photoRows.map(r => r.id));
  return {
    count: stats._count._all,
    average: stats._avg.rating === null ? null : Math.round(stats._avg.rating * 10) / 10,
    reviews: rows.map(r => ({ id: r.id, author: r.author, rating: r.rating, comment: r.comment, date: r.createdAt.toISOString(), hasPhoto: photos.has(r.id) })),
  };
}
