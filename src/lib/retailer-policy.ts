import { PRODUCTS } from './products';

export const WHOLESALE_SKUS = Object.values(PRODUCTS).filter(p => p.active && p.purchasable)
  .flatMap(p => Object.keys(p.prices).map(size => ({
    sku: p.id + '-' + size, productId: p.id, name: p.name + ' – ' + size,
    size, image: '/' + p.image, kg: size.endsWith('kg') ? Number(size.slice(0, -2)) : Number(size.slice(0, -1)) / 1000,
  })));
export type Price = { sku: string; pricePaise: number; minimumQty: number; enabled: boolean };
export type WholesaleCatalogItem = typeof WHOLESALE_SKUS[number] & {pricePaise: number; minimumQty: number; available: boolean};
export function buildWholesaleCatalog(prices: Price[], inventory: {id:string; stockStatus:string}[]): WholesaleCatalogItem[] {
  return WHOLESALE_SKUS.flatMap(product => {
    const price = prices.find(p => p.sku === product.sku && p.enabled);
    if (!price || !Number.isSafeInteger(price.pricePaise) || price.pricePaise < 1 || !Number.isSafeInteger(price.minimumQty) || price.minimumQty < 1 || price.minimumQty > 1000) return [];
    const stock = inventory.find(p => p.id === product.productId);
    return [{...product, pricePaise:price.pricePaise, minimumQty:price.minimumQty, available: !stock || stock.stockStatus === 'IN_STOCK'}];
  });
}
export type RetailItem = { sku: string; name: string; quantity: number; pricePaise: number; kg: number };
export function quoteRetailOrder(input: unknown, prices: Price[], available: Set<string>) {
  if (!Array.isArray(input) || input.length < 1 || input.length > WHOLESALE_SKUS.length) throw new Error('Select at least one product.');
  const seen = new Set<string>();
  const items: RetailItem[] = input.map(x => {
    const sku = typeof x?.sku === 'string' ? x.sku : '';
    const product = WHOLESALE_SKUS.find(p => p.sku === sku);
    const price = prices.find(p => p.sku === sku && p.enabled);
    if (!product || !price || !available.has(sku) || seen.has(sku)) throw new Error('A selected product is unavailable.');
    seen.add(sku);
    if (!Number.isSafeInteger(x.quantity) || x.quantity < price.minimumQty || x.quantity > 1000) throw new Error('Invalid quantity for ' + product.name + '.');
    return {sku, name: product.name, quantity: x.quantity, pricePaise: price.pricePaise, kg: product.kg};
  });
  const totalPaise = items.reduce((sum, item) => sum + item.pricePaise * item.quantity, 0);
  if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0 || totalPaise > 100_000_000) throw new Error('Order value is outside the supported range.');
  return { items, totalPaise };
}
// The submitted price is only a confirmation of the quote the user saw, never a price source.
export function quoteFirstOrder(input: unknown, catalog: WholesaleCatalogItem[]) {
  const quote = quoteRetailOrder(input, catalog.map(p=>({...p,enabled:true})), new Set(catalog.filter(p=>p.available).map(p=>p.sku)));
  if (!(input as {sku:string; expectedPricePaise?:number}[]).every(line =>
    quote.items.some(item => item.sku === line.sku && item.pricePaise === line.expectedPricePaise))) {
    throw new Error('Wholesale pricing has changed. Refresh the catalogue and confirm the current prices.');
  }
  return quote;
}
export const NEXT_STATUS: Record<string, string[]> = { REQUESTED: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['DISPATCHED', 'CANCELLED'], DISPATCHED: ['DELIVERED'], DELIVERED: [], CANCELLED: [] };
export function canTransition(from: string, to: string) { return NEXT_STATUS[from]?.includes(to) ?? false; }
