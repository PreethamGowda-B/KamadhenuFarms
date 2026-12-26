export const REVIEW_MAX_PHOTO_BYTES = 500_000;
export const PAID_REVIEW_STATUSES = ['PAID', 'FULLY_PAID'] as const;
export function isReviewableOrder(order: { orderStatus: string; paymentStatus: string }) {
  return order.orderStatus === 'DELIVERED' && (PAID_REVIEW_STATUSES as readonly string[]).includes(order.paymentStatus);
}
export function validReview(rating: unknown, comment: unknown): rating is number {
  return typeof rating === 'number' && Number.isInteger(rating) && rating >= 1 && rating <= 5 &&
    typeof comment === 'string' && comment.trim().length >= 10 && comment.trim().length <= 1500;
}
export function reviewAuthor(fullName: string) {
  const first = fullName.trim().split(/\s+/)[0]?.replace(/[^\p{L}\p{M}'’-]/gu, '').slice(0, 40);
  return first || 'Verified customer';
}
export function reviewSummary<T extends {rating: number}>(reviews: readonly T[]) {
  const count = reviews.length;
  return { count, average: count ? Math.round(reviews.reduce((n, r) => n + r.rating, 0) / count * 10) / 10 : null };
}
