import { AUTHORITATIVE_PRICES, PRODUCTS } from './products';

export type RetailPriceCatalog = typeof AUTHORITATIVE_PRICES;
export type RetailPriceRow = { id: string; retailPrices?: unknown };
export const MAX_RETAIL_PRICE = 100000;

// Whole rupees match the existing checkout, discount and shipping calculations.
export function validateRetailPrices(id: string, input: unknown): Record<string, number> | null {
  if (!Object.prototype.hasOwnProperty.call(PRODUCTS, id) || !input || typeof input !== 'object' || Array.isArray(input)) return null;
  const values = input as Record<string, unknown>;
  const variants = Object.keys(PRODUCTS[id].prices);
  if (Object.keys(values).length !== variants.length || !variants.every(size =>
    Object.prototype.hasOwnProperty.call(values, size) && typeof values[size] === 'number' &&
    Number.isSafeInteger(values[size]) && (values[size] as number) >= 1 && (values[size] as number) <= MAX_RETAIL_PRICE
  )) return null;
  return Object.fromEntries(variants.map(size => [size, values[size] as number]));
}

export function retailPriceCatalog(rows: readonly RetailPriceRow[]): RetailPriceCatalog {
  const byId = new Map(rows.map(row => [row.id, row.retailPrices]));
  return Object.fromEntries(Object.values(PRODUCTS).map(product => {
    const saved = byId.get(product.id);
    const prices = saved == null ? { ...product.prices } : validateRetailPrices(product.id, saved);
    // An invalid persisted price must not silently produce a different charge.
    if (!prices) throw new Error('Invalid stored retail prices for ' + product.id);
    return [product.id, { name: product.name, prices }];
  }));
}

export function sameRetailPrices(a: Record<string, number>, b: Record<string, number>): boolean {
  return Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(key => a[key] === b[key]);
}

export function priceAcknowledged(catalog: RetailPriceCatalog, id: string, size: string, expected: unknown): boolean {
  const current = catalog[id]?.prices[size];
  if (!Number.isSafeInteger(current) || current <= 0) return false;
  // Legacy pages without price acknowledgement may proceed only at the original price.
  return expected === undefined ? current === AUTHORITATIVE_PRICES[id]?.prices[size] : expected === current;
}

export function liveCartSubtotal(catalog: RetailPriceCatalog, items: unknown): number | null {
  if (!Array.isArray(items) || items.length < 1 || items.length > 20) return null;
  let total = 0;
  for (const item of items) {
    const id = item?.productId ?? item?.id;
    const size = item?.weightVariant ?? item?.size ?? item?.variant;
    const qty = Number(item?.quantity ?? item?.qty);
    if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(PRODUCTS, id) ||
        typeof size !== 'string' || !PRODUCTS[id].active || !PRODUCTS[id].purchasable ||
        !Number.isInteger(qty) || qty < 1 || qty > 50) return null;
    const price = catalog[id]?.prices[size];
    if (!Number.isSafeInteger(price) || price <= 0) return null;
    total += price * qty;
  }
  return total;
}
