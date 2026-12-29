import { PRODUCTS } from './products';

export const ANALYTICS_CONTEXT_KEY = 'khf_ga4_context_v2';
export const ANALYTICS_CHECKOUT_CONTEXT_COOKIE = 'khf_ga4_checkout_context_v2';
export const ANALYTICS_CHECKOUT_CONTEXT_PATH = '/api/checkout';
export const ANALYTICS_CONSENT_COOKIE = 'khf_analytics_consent_v2';
export const CONTEXT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const STORE_ORIGIN = 'https://www.kamadhenuhoneyfarms.in';
export type GAContext = { clientId: string; sessionId: number; capturedAt: number };
type GAItem = { item_id: string; item_name: string; item_variant: string; item_category: string; price: number; quantity: number };
type ItemInput = { id: string; size: string; qty: number };
const EVENTS = ['view_item', 'add_to_cart', 'begin_checkout', 'view_cart', 'remove_from_cart'] as const;
export type StoreEvent = typeof EVENTS[number] | 'whatsapp_click';

export function parseAnalyticsContext(value: unknown, now = Date.now()): GAContext | null {
  if (!value || typeof value !== 'object') return null;
  const { clientId, sessionId, capturedAt } = value as Partial<GAContext>;
  if (typeof clientId !== 'string' || !/^\d{1,20}\.\d{1,20}$/.test(clientId) ||
      typeof sessionId !== 'number' || !Number.isSafeInteger(sessionId) || sessionId <= 0 ||
      typeof capturedAt !== 'number' || !Number.isFinite(capturedAt) || capturedAt > now || now - capturedAt > CONTEXT_MAX_AGE_MS) return null;
  // GA session IDs are Unix timestamps in seconds. Do not attach stale sessions to purchases.
  if (sessionId * 1000 > now + 60_000 || now - sessionId * 1000 > CONTEXT_MAX_AGE_MS) return null;
  return { clientId, sessionId, capturedAt };
}

// Short-lived first-party checkout cookie: only numeric GA IDs, no order or customer data.
// Restricted to checkout routes; the private confirmation page never loads the Google tag.
export function encodeAnalyticsCheckoutContext(context: GAContext): string {
  return [context.clientId, context.sessionId, context.capturedAt].join(':');
}
export function parseAnalyticsCheckoutContext(value: unknown, now = Date.now()): GAContext | null {
  if (typeof value !== 'string' || value.length > 100) return null;
  const match = /^(\d{1,20}\.\d{1,20}):(\d{1,16}):(\d{1,16})$/.exec(value);
  if (!match) return null;
  return parseAnalyticsContext({ clientId: match[1], sessionId: Number(match[2]), capturedAt: Number(match[3]) }, now);
}

function catalogItem(input: unknown, priceOverride?: number): GAItem | null {
  if (!input || typeof input !== 'object') return null;
  const { id, size, qty } = input as Partial<ItemInput>;
  if (typeof id !== 'string' || !/^p[1-4]$/.test(id) || typeof size !== 'string' ||
      typeof qty !== 'number' || !Number.isSafeInteger(qty) || qty < 1 || qty > 100) return null;
  const product = PRODUCTS[id];
  const publicPrice = product?.prices[size];
  if (!product || typeof publicPrice !== 'number' || !Number.isFinite(publicPrice)) return null;
  const price = priceOverride ?? publicPrice;
  if (!Number.isFinite(price) || price < 0 || price > 100000) return null;
  return { item_id: id + '-' + size, item_name: product.name, item_variant: size, item_category: product.category, price, quantity: qty };
}

export function publicEvent(name: string, input?: unknown) {
  if (name === 'whatsapp_click') return { contact_method: 'whatsapp' };
  if (!(EVENTS as readonly string[]).includes(name) || !Array.isArray(input) || input.length < 1 || input.length > 20) return null;
  const items = input.map((item) => catalogItem(item));
  if (items.some((item) => !item)) return null;
  const safe = items as GAItem[];
  return { currency: 'INR', value: Math.round(safe.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100, items: safe };
}

export function productView(pathname: string): ItemInput[] | null {
  const match = /^\/products\/(pure-raw-honey|dry-fruits-honey)\/(250g|500g|1kg)$/.exec(pathname);
  return match ? [{ id: match[1] === 'pure-raw-honey' ? 'p1' : 'p2', size: match[2], qty: 1 }] : null;
}

// Only a specific public business number is a sales inquiry; do not send message text or URL.
export function isBusinessWhatsApp(href: string) {
  try {
    const url = new URL(href);
    return url.protocol === 'https:' && url.hostname === 'wa.me' && url.pathname === '/919980114675';
  } catch { return false; }
}

type PurchaseOrder = {
  currency: string; subtotal: number; discount: number; shippingFee: number; total: number;
  paymentStatus: string; orderStatus: string; paymentMethod: string; cashfreePaymentId: string | null;
  items: Array<{ productId: string; weightVariant: string; quantity: number; unitPrice: number; totalPrice: number }>;
};

export function purchaseEvent(order: PurchaseOrder, transactionId: string) {
  if (!/^[a-f0-9]{64}$/.test(transactionId) || order.currency !== 'INR' ||
      !['PAID', 'FULLY_PAID'].includes(order.paymentStatus) ||
      ['CANCELLED', 'RETURNED'].includes(order.orderStatus) ||
      !['CASHFREE', 'COD'].includes(order.paymentMethod) || !order.cashfreePaymentId) return null;
  if (!Array.isArray(order.items) || !order.items.length || order.items.length > 20) return null;
  if (![order.subtotal, order.discount, order.shippingFee, order.total].every((n) => Number.isFinite(n) && n >= 0)) return null;
  const cents = (n: number) => Math.round(n * 100);
  const subtotal = cents(order.subtotal), discount = cents(order.discount), shipping = cents(order.shippingFee);
  if (subtotal < 1 || discount > subtotal || cents(order.total) !== subtotal - discount + shipping) return null;
  const lines = order.items.map((line) => {
    const item = catalogItem({ id: line.productId, size: line.weightVariant, qty: line.quantity }, line.unitPrice);
    if (!item || cents(line.totalPrice) !== cents(line.unitPrice) * line.quantity) return null;
    return { item, cents: cents(line.totalPrice) };
  });
  if (lines.some((line) => !line) || lines.reduce((sum, line) => sum + (line?.cents ?? 0), 0) !== subtotal) return null;
  // Allocate discount exactly in paise; split quantities if rounding leaves a one-paise difference.
  let cumulative = 0, allocated = 0;
  const items: GAItem[] = [];
  for (const line of lines) {
    if (!line) return null;
    cumulative += line.cents;
    const nextAllocated = Math.round(discount * cumulative / subtotal);
    const net = line.cents - (nextAllocated - allocated);
    allocated = nextAllocated;
    const unit = Math.floor(net / line.item.quantity), extra = net % line.item.quantity;
    if (line.item.quantity - extra > 0) items.push({ ...line.item, price: unit / 100, quantity: line.item.quantity - extra });
    if (extra > 0) items.push({ ...line.item, price: (unit + 1) / 100, quantity: extra });
  }
  return { transaction_id: transactionId, currency: 'INR', value: (subtotal - discount) / 100, shipping: shipping / 100, items };
}
