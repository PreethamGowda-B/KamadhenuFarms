import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { merchantOffers, merchantFeed } from '../src/lib/merchant-catalog';
import { merchantProductSchema, honeyBreadcrumbSchema, websiteSchema, farmLocalBusinessSchema } from '../src/lib/merchant-structured-data';
import { analyticsPage, merchantAttributionLocation } from '../src/lib/store-analytics';
import { metaStoreEvent } from '../src/lib/meta-pixel';
import sitemap from '../src/app/sitemap';

const origin = 'https://www.kamadhenuhoneyfarms.in';
const offers = merchantOffers([]).filter(offer => !offer.pendingPhotoReview);

describe('SEO, catalog and safe attribution', () => {
  it('links each of the six live feed variants in the homepage footer and sitemap', () => {
    const html = fs.readFileSync('index.html', 'utf8');
    expect(offers).toHaveLength(6);
    const urls = sitemap().map(entry => entry.url);
    for (const offer of offers) {
      expect(html).toContain('href="' + offer.path + '"');
      expect(urls).toContain(offer.link);
      expect(merchantFeed(offers)).toContain('<g:id>' + offer.id + '</g:id>');
    }
    expect(html).toContain('href="/honey-in-bangalore"');
    expect(urls).toContain(origin + '/honey-in-bangalore');
    expect(urls.some(url => /order-confirmation|track-order|admin|product-reviews/.test(url))).toBe(false);
  });
  it('uses corresponding variant IDs in schema, Meta and feed without invented reviews', () => {
    for (const offer of offers) {
      const schema = merchantProductSchema(offer, true);
      expect(schema.sku).toBe(offer.id);
      expect(schema.inProductGroupWithID).toBe(offer.groupId);
      expect(schema.url).toBe(offer.link);
      expect(schema.offers.price).toBe(offer.price.toFixed(2));
      expect(schema).not.toHaveProperty('aggregateRating');
      expect(metaStoreEvent('view_item', [{id:offer.productId,size:offer.size,qty:1}])?.params.content_ids).toEqual([offer.id]);
      expect(honeyBreadcrumbSchema(offer).itemListElement.at(-1)?.item).toBe(offer.link);
    }
    expect(websiteSchema().url).toBe(origin + '/');
    expect(farmLocalBusinessSchema().address.postalCode).toBe('562130');
  });
  it('keeps Google free-listing attribution but never copies arbitrary query data', () => {
    const location = origin + '/products/pure-raw-honey/250g';
    expect(merchantAttributionLocation(location, 'srsltid=ABC-123&email=someone%40example.com&orderNumber=SECRET')).toBe(location + '?srsltid=ABC-123');
    expect(merchantAttributionLocation(location, 'srsltid=one&srsltid=two')).toBe(location);
    expect(merchantAttributionLocation(location, 'srsltid=bad%40value&token=secret')).toBe(location);
    expect(merchantAttributionLocation(location, 'utm_content=universal_cart')).toBe(location + '?utm_content=universal_cart');
    expect(merchantAttributionLocation(location, 'utm_content=private')).toBe(location);
    expect(analyticsPage(origin, '/order-confirmation')).toBeNull();
    expect(analyticsPage(origin, '/honey-in-bangalore')?.page_location).toBe(origin + '/honey-in-bangalore');
  });
});
