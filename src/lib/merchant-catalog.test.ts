import { describe, it, expect } from 'vitest';
import { merchantOffers, merchantFeed } from './merchant-catalog';

describe('Merchant Center catalog', () => {
  it('uses stable variant IDs and current authoritative prices', () => {
    const offers = merchantOffers([]);
    expect(offers).toHaveLength(8);
    expect(new Set(offers.map(o => o.id)).size).toBe(8);
    expect(new Set(offers.map(o => o.link)).size).toBe(8);
    expect(offers.map(o => [o.id, o.price])).toEqual([
      ['p1-250g',250],['p1-500g',449],['p1-1kg',849],
      ['p2-250g',449],['p2-500g',699],['p2-1kg',1199],
      ['p3-500g',749],['p4-500g',1199],
    ]);
  });
  it('uses inventory overrides and treats restocking as unavailable', () => {
    const offers = merchantOffers([{id:'p1',stockStatus:'OUT_OF_STOCK'},{id:'p2',stockStatus:'RESTOCKING_SOON'},{id:'p3',stockStatus:'IN_STOCK'}]);
    expect(offers.filter(o => ['p1','p2'].includes(o.productId)).every(o => o.availability === 'out_of_stock')).toBe(true);
    expect(offers.find(o => o.productId === 'p3')?.availability).toBe('in_stock');
  });
  it('outputs valid-shaped XML with escaped fields and holds unverified image listings', () => {
    const offers = merchantOffers([]);
    offers[0].description = 'Honey & <test> "example"';
    const xml = merchantFeed(offers);
    expect(xml.match(/<item>/g)).toHaveLength(6);
    expect(xml).toContain('Honey &amp; &lt;test&gt; &quot;example&quot;');
    expect(xml).toContain('<g:price>250.00 INR</g:price>');
    expect(xml).toContain('<g:item_group_id>p1</g:item_group_id>');
    expect(xml).not.toContain('<g:id>p3-500g</g:id>');
    expect(xml).not.toContain('<g:gtin>');
  });
});
