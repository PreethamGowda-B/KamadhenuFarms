import { getAllActiveProducts } from './products';
import { retailPriceCatalog } from './retail-pricing';
import { calculateGrossWeightKg } from './shipping';

export const MERCHANT_ORIGIN = 'https://www.kamadhenuhoneyfarms.in';
export const MERCHANT_BRAND = 'Kamadhenu Honey Farms';

// Hold honeycomb listings until accurate product photos (or documented, correctly tagged AI imagery) are confirmed.
const PHOTO_REVIEW = new Set(['p3', 'p4']);

const PRODUCT_SLUGS: Record<string, string> = {
  p1: 'pure-raw-honey',
  p2: 'dry-fruits-honey',
  p3: 'bee-crafted-honeycomb-jar',
  p4: 'raw-honeycomb',
};

export type StockRow = { id: string; stockStatus: string; retailPrices?: unknown };
export type MerchantOffer = {
  id: string;
  productId: string;
  slug: string;
  size: string;
  title: string;
  description: string;
  price: number;
  brand: string;
  path: string;
  link: string;
  imagePath: string;
  imageLink: string;
  availability: 'in_stock' | 'out_of_stock';
  groupId?: string;
  shippingWeightKg: number;
  pendingPhotoReview: boolean;
};

export function merchantOffers(inventory: readonly StockRow[]): MerchantOffer[] {
  const catalog = retailPriceCatalog(inventory);
  const status = new Map(inventory.map((row) => [row.id, row.stockStatus]));
  return getAllActiveProducts().flatMap((p) => {
    const slug = PRODUCT_SLUGS[p.id];
    if (!slug) return [];
    const stock = status.get(p.id);
    const inStock = p.purchasable && (stock === undefined ? p.inStock : stock === 'IN_STOCK');
    const imagePath = '/' + p.image.replace(/^\/+/, '');
    const variants = Object.entries(catalog[p.id].prices).filter(([, price]) => Number.isFinite(price) && price > 0);
    return variants.map(([size, price]): MerchantOffer => {
      const path = '/products/' + slug + '/' + encodeURIComponent(size);
      const title = p.id === 'p1'
        ? `Pure Raw Honey - ${size} - Multifloral`
        : p.id === 'p2'
          ? `Dry Fruits Honey - ${size} - Almonds, Cashews, Pistachios & Walnuts`
          : p.name + ' - ' + size;
      return {
        id: p.id + '-' + size,
        productId: p.id,
        slug,
        size,
        title,
        description: p.id === 'p1'
          ? `${size} jar of pure raw multifloral honey from Kamadhenu Honey Farms. Collected from our own bee colonies in Thavarekere, near Bengaluru. Unheated and made without added sugar. Enjoy with toast, yogurt, tea or other foods.`
          : p.id === 'p2'
            ? `${size} jar of dry fruits honey from Kamadhenu Honey Farms, made with raw honey blended with almonds, cashews, pistachios and walnuts. Enjoy with toast, yogurt or as a topping. Contains tree nuts.`
            : p.baseDesc,
        price,
        brand: MERCHANT_BRAND,
        path,
        link: MERCHANT_ORIGIN + path,
        imagePath,
        imageLink: new URL(imagePath, MERCHANT_ORIGIN).href,
        // No time estimate is invented for preorder/restocking offers.
        availability: inStock ? 'in_stock' : 'out_of_stock',
        groupId: variants.length > 1 ? p.id : undefined,
        shippingWeightKg: calculateGrossWeightKg([{productId:p.id,weightVariant:size,quantity:1}]),
        pendingPhotoReview: PHOTO_REVIEW.has(p.id),
      };
    });
  });
}

function xml(value: string | number): string {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export function merchantFeed(offers: readonly MerchantOffer[]): string {
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">',
    '<channel>',
    '<title>' + xml(MERCHANT_BRAND) + '</title>',
    '<link>' + MERCHANT_ORIGIN + '</link>',
    '<description>Kamadhenu Honey Farms product catalog</description>',
  ];
  for (const offer of offers) {
    if (offer.pendingPhotoReview) continue;
    const attrs: Record<string, string> = {
      id: offer.id,
      link: offer.link,
      image_link: offer.imageLink,
      price: offer.price.toFixed(2) + ' INR',
      availability: offer.availability,
      condition: 'new',
      brand: offer.brand,
      size: offer.size,
      shipping_weight: offer.shippingWeightKg.toFixed(2) + ' kg',
      google_product_category: '4947',
      product_type: offer.productId === 'p1' ? 'Food > Honey > Raw Honey'
        : offer.productId === 'p2' ? 'Food > Honey > Dry Fruits Honey' : 'Food > Honey',
    };
    if (offer.groupId) attrs.item_group_id = offer.groupId;
    lines.push('<item>');
    // Google requires structured attributes to identify generative-AI-assisted copy.
    for (const [key, value] of Object.entries({
      structured_title: `${offer.title} - ${offer.brand}`,
      structured_description: offer.description,
    })) {
      lines.push('<g:' + key + '><g:digital_source_type>trained_algorithmic_media</g:digital_source_type><g:content>'
        + xml(value) + '</g:content></g:' + key + '>');
    }
    for (const [key, value] of Object.entries(attrs)) lines.push('<g:' + key + '>' + xml(value) + '</g:' + key + '>');
    lines.push('</item>');
  }
  lines.push('</channel>', '</rss>');
  return lines.join('\n');
}
