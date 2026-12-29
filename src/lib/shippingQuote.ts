/**
 * Short-lived, server-signed shipping quotes. The browser can reuse a quote
 * across serverless instances, but cannot alter its fee, destination or cart.
 * Prices, inventory, discounts, identity and payment verification remain server-side.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { AUTHORITATIVE_PRICES, PRODUCTS } from '@/lib/products';
import type { RetailPriceCatalog } from '@/lib/retail-pricing';
import type { ShippingCalculationResult } from '@/lib/shipping';

export const SHIPPING_QUOTE_TTL_MS = 120_000;

function signingKey(): Buffer | null {
  const secret = (process.env.ORDER_TOKEN_SECRET || process.env.JWT_SECRET || '').trim();
  if (secret.length < 32) return null;
  // Separate this HMAC purpose from auth and order access tokens.
  return createHmac('sha256', secret).update('khf-shipping-quote-v1').digest();
}

function quoteContext(pincode: string, items: unknown, subtotal: unknown, catalog: RetailPriceCatalog): string | null {
  if (!/^[1-9]\d{5}$/.test(pincode) || !Array.isArray(items) ||
      items.length === 0 || items.length > 20 || typeof subtotal !== 'number' ||
      !Number.isSafeInteger(subtotal) || subtotal <= 0) return null;
  let calculatedSubtotal = 0;
  const lines: string[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') return null;
    // Use the exact same variant and quantity that the shipping calculator saw.
    // In particular, reject whitespace around a variant rather than normalizing it.
    const productId = typeof item.productId === 'string' ? item.productId : '';
    const variant = typeof item.weightVariant === 'string' ? item.weightVariant : '';
    const quantity = item.quantity;
    const product = PRODUCTS[productId];
    const unitPrice = catalog[productId]?.prices[variant];
    if (!product?.active || !product.purchasable || !Number.isSafeInteger(unitPrice) ||
        unitPrice <= 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 50) return null;
    calculatedSubtotal += unitPrice * quantity;
    lines.push(JSON.stringify([productId, variant, quantity]));
  }
  // Never sign a quote using an unverified, client-supplied subtotal.
  if (calculatedSubtotal !== subtotal) return null;
  return JSON.stringify([pincode, subtotal, lines.sort()]);
}

function isUsableResult(result: unknown): result is ShippingCalculationResult {
  if (!result || typeof result !== 'object') return false;
  const r = result as ShippingCalculationResult;
  return r.serviceable === true && Number.isSafeInteger(r.shippingFee) && r.shippingFee >= 0 &&
    typeof r.courierName === 'string' && r.courierName.length <= 250 &&
    typeof r.estimatedDays === 'string' && r.estimatedDays.length <= 150;
}

export function issueShippingQuote(
  pincode: string, items: unknown, subtotal: unknown, result: ShippingCalculationResult,
  now = Date.now(), catalog: RetailPriceCatalog = AUTHORITATIVE_PRICES,
): string | undefined {
  const key = signingKey();
  const context = quoteContext(pincode, items, subtotal, catalog);
  if (!key || !context || !isUsableResult(result)) return undefined;
  const body = Buffer.from(JSON.stringify({ context, expiresAt: now + SHIPPING_QUOTE_TTL_MS, result }), 'utf8').toString('base64url');
  const signature = createHmac('sha256', key).update(body).digest('base64url');
  return `${body}.${signature}`;
}

export function verifyShippingQuote(
  token: unknown, pincode: string, items: unknown, subtotal: unknown,
  now = Date.now(), catalog: RetailPriceCatalog = AUTHORITATIVE_PRICES,
): ShippingCalculationResult | null {
  if (typeof token !== 'string' || token.length > 4096) return null;
  const key = signingKey();
  const context = quoteContext(pincode, items, subtotal, catalog);
  if (!key || !context) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 2 || !parts.every(part => /^[A-Za-z0-9_-]+$/.test(part))) return null;
    const [body, signature] = parts;
    const expected = createHmac('sha256', key).update(body).digest();
    const actual = Buffer.from(signature, 'base64url');
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (decoded.context !== context || !Number.isFinite(decoded.expiresAt) ||
        decoded.expiresAt <= now || decoded.expiresAt > now + SHIPPING_QUOTE_TTL_MS ||
        !isUsableResult(decoded.result)) return null;
    return decoded.result;
  } catch {
    return null;
  }
}
