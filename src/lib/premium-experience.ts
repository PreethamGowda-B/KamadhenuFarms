import { merchantOffers, type MerchantOffer } from './merchant-catalog';

export const DELIVERY_INTERVALS = [30, 60, 90] as const;
export const PUBLIC_ORIGIN = 'https://www.kamadhenuhoneyfarms.in';

export function normalizeBatchCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9-]{2,39}$/.test(code) ? code : null;
}
export function validDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function validSelection(id: unknown, quantity: unknown) {
  if (typeof id !== 'string' || typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 12) return null;
  const offer = merchantOffers([]).find(item => item.id === id);
  return offer ? { offer, quantity } : null;
}
export function clubProgress(orders: readonly { subtotal: number; discount: number }[]) {
  const spend = orders.reduce((sum, order) => sum + Math.max(0, order.subtotal - order.discount), 0);
  const points = Math.floor(spend / 100);
  return { points, delivered: orders.length, tier: points >= 100 ? 'Golden Hive' : points >= 30 ? 'Honey Keeper' : 'Farm Friend', next: points >= 100 ? null : points >= 30 ? 100 : 30 };
}
export function guideProducts(offers: readonly MerchantOffer[], goal: string) {
  const available = offers.filter(o => o.availability === 'in_stock' && !o.pendingPhotoReview);
  if (goal === 'gift') return available.filter(o => o.productId === 'p2');
  if (goal === 'try') return available.filter(o => o.productId === 'p1' && o.size === '250g');
  if (goal === 'family') return available.filter(o => o.productId === 'p1' && o.size === '1kg');
  if (goal === 'nuts') return available.filter(o => o.productId === 'p1');
  return available.filter(o => o.productId === 'p1' || o.productId === 'p2');
}

export const GUIDE_INTENTS = ['try','family','gift','nuts','compare','shipping','returns','orders','contact'] as const;
export type GuideIntent = typeof GUIDE_INTENTS[number];
export function isGuideIntent(value: unknown): value is GuideIntent {
  return typeof value === 'string' && GUIDE_INTENTS.some(intent=>intent===value);
}
// Medical, financial, account-specific and unrecognized questions are directed to a person.
export function classifyGuideQuestion(value: string): GuideIntent | null {
  const text=value.toLowerCase();
  if (/allerg|diabet|cure|treat|pregnan|infant|baby|medic|disease|health|otp|password|upi|bank|card|refund status/.test(text)) return 'contact';
  if (/refund|return|damage|broken/.test(text)) return 'returns';
  if (/order|track|invoice|payment status/.test(text)) return 'orders';
  if (/shipping|delivery|pincode|pin code|courier|dispatch/.test(text)) return 'shipping';
  if (/no nuts|without nuts|avoid nuts|nut.free/.test(text)) return 'nuts';
  if (/gift|birthday|wedding|festival|corporate|dry fruit/.test(text)) return 'gift';
  if (/family|1 ?kg|large|pantry/.test(text)) return 'family';
  if (/try|small|250 ?g|first time|sample/.test(text)) return 'try';
  if (/compare|price|size|honey|product|cost/.test(text)) return 'compare';
  return null;
}
