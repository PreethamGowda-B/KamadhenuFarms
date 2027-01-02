import { describe, expect, it } from 'vitest';
import { merchantFeed, merchantOffers, MERCHANT_BRAND } from '@/lib/merchant-catalog';

describe('Merchant listing optimization', () => {
  const offers = merchantOffers([]);
  const visible = offers.filter(offer => !offer.pendingPhotoReview);
  const feed = merchantFeed(offers);

  it('retains all six existing IDs, destinations and approved catalog prices', () => {
    expect(visible.map(o => [o.id, o.price])).toEqual([
      ['p1-250g', 250], ['p1-500g', 449], ['p1-1kg', 849],
      ['p2-250g', 449], ['p2-500g', 699], ['p2-1kg', 1199],
    ]);
    for (const offer of visible) {
      expect(offer.link).toBe(`https://www.kamadhenuhoneyfarms.in/products/${offer.slug}/${offer.size}`);
      expect(offer.title).toContain(offer.size);
      expect(feed).toContain(`<g:id>${offer.id}</g:id>`);
      expect(offer.title.length + MERCHANT_BRAND.length + 3).toBeLessThanOrEqual(150);
      expect(offer.description).toContain(offer.size);
    }
  });

  it('uses properly marked structured title and description and escapes XML', () => {
    expect(feed.match(/<g:structured_title>/g)).toHaveLength(6);
    expect(feed.match(/<g:structured_description>/g)).toHaveLength(6);
    expect(feed.match(/<g:digital_source_type>trained_algorithmic_media<\/g:digital_source_type>/g)).toHaveLength(12);
    expect(feed).not.toContain('<g:title>');
    expect(feed).not.toContain('<g:description>');
    expect(feed).toContain('Pistachios &amp; Walnuts');
    expect(feed).toContain('Contains tree nuts.');
    expect(feed.match(/<g:google_product_category>4947<\/g:google_product_category>/g)).toHaveLength(6);
  });

  it('still reflects real-time stock and price, and holds unverified photos', () => {
    const live = merchantOffers([{ id: 'p1', stockStatus: 'OUT_OF_STOCK', retailPrices: { '250g': 275, '500g': 449, '1kg': 849 } }]);
    expect(live.find(o => o.id === 'p1-250g')).toMatchObject({ price: 275, availability: 'out_of_stock' });
    expect(merchantFeed(live)).toContain('<g:price>275.00 INR</g:price>');
    expect(feed).not.toContain('<g:id>p3-');
    expect(feed).not.toContain('<g:id>p4-');
  });
});
