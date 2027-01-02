export const GOOGLE_REVIEWS_MERCHANT_ID = 5944084670;
export const REVIEW_ORIGIN = 'https://www.kamadhenuhoneyfarms.in';
export const REVIEW_WINDOW_MS = 24 * 60 * 60 * 1000;

export type ReviewOptIn = {
  merchant_id: number;
  order_id: string;
  email: string;
  delivery_country: 'IN';
  estimated_delivery_date: string;
};

export function realReviewEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(email)) return null;
  // The checkout substitutes a mobile-number mailbox when email is omitted.
  // Never share such a placeholder or its embedded phone number with Google.
  if (/^\d+@kamadhenuhoneyfarms\.in$/.test(email)) return null;
  return email;
}

export function recentReviewDate(date: Date | null, now = Date.now()): boolean {
  const t = date?.getTime() ?? NaN;
  return Number.isFinite(t) && t <= now && now - t <= REVIEW_WINDOW_MS;
}

/** Website estimates: one dispatch day, then up to 2/3/4/6 transit days.
 * Use IST calendar dates, skip Sundays and allow an additional day for delays.
 * This is a survey scheduling estimate, not a new shipping guarantee. */
export function estimateReviewDeliveryDate(paidAt: Date, pincode: string): string | null {
  if (!/^[1-9]\d{5}$/.test(pincode) || !Number.isFinite(paidAt.getTime())) return null;
  const prefix = Number(pincode.slice(0, 2));
  const transit = /^(560|562)/.test(pincode) ? 2 : [56, 57, 58, 59].includes(prefix) ? 3
    : (prefix >= 50 && prefix <= 53) || (prefix >= 60 && prefix <= 64) || (prefix >= 67 && prefix <= 69) ? 4 : 6;
  const date = new Date(paidAt.getTime() + 330 * 60 * 1000);
  let days = 2 + transit;
  while (days > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (date.getUTCDay() !== 0) days--;
  }
  return date.toISOString().slice(0, 10);
}
