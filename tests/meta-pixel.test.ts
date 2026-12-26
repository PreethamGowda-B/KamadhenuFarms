import { describe, expect, it } from 'vitest';
import { META_PIXEL_ID, metaStoreEvent, safeMetaUrl, validMetaCookie } from '../src/lib/meta-pixel';
const home = 'https://www.kamadhenuhoneyfarms.in';
describe('public Meta events', () => {
  it('uses the assigned pixel and real SKU prices', () => {
    expect(META_PIXEL_ID).toBe('1543505327593335');
    const e = metaStoreEvent('add_to_cart', [{id:'p1',size:'500g',qty:2,price:1,email:'private@example.com'}]);
    expect(e).toMatchObject({name:'AddToCart',params:{currency:'INR',value:898,content_ids:['p1-500g'],contents:[{id:'p1-500g',quantity:2,item_price:449}],num_items:2}});
    expect(JSON.stringify(e)).not.toContain('private');
  });
  it('maps checkout and product views, never browser purchase', () => {
    const items = [{id:'p2',size:'250g',qty:1}];
    expect(metaStoreEvent('view_item',items)?.name).toBe('ViewContent');
    expect(metaStoreEvent('begin_checkout',items)?.name).toBe('InitiateCheckout');
    expect(metaStoreEvent('purchase',items)).toBeNull();
    expect(metaStoreEvent('constructor',items)).toBeNull();
    expect(metaStoreEvent('add_to_cart',[{id:'p1',size:'1kg',qty:-1}])).toBeNull();
    expect(metaStoreEvent('add_to_cart',[{id:'p3',size:'500g',qty:1}])).toBeNull();
  });
  it('permits canonical public pages and genuine click parameters', () => {
    expect(safeMetaUrl(home + '/')).toBe(true);
    expect(safeMetaUrl(home + '/products/pure-raw-honey/500g')).toBe(true);
    expect(safeMetaUrl(home + '/?fbclid=example123','https://www.facebook.com/')).toBe(true);
  });
  it('allows only valid public product-selection route parameters and known anchors', () => {
    expect(safeMetaUrl(home + '/?merchantProduct=p1&merchantSize=500g#product-p1')).toBe(true);
    expect(safeMetaUrl(home + '/#benefits')).toBe(true);
    expect(safeMetaUrl(home + '/#how-to-buy')).toBe(true);
    expect(safeMetaUrl(home + '/?merchantProduct=p1&merchantSize=500g&token=secret')).toBe(false);
    expect(safeMetaUrl(home + '/?merchantProduct=p1&merchantSize=500g#product-p2')).toBe(false);
    expect(safeMetaUrl(home + '/?merchantProduct=p1')).toBe(false);
    expect(safeMetaUrl(home + '/?merchantProduct=p1&merchantProduct=p2&merchantSize=500g')).toBe(false);
    expect(safeMetaUrl(home + '/?merchantProduct=private&merchantSize=500g')).toBe(false);
  });
  it('rejects unknown URL fields, private routes, previews and sensitive referrers', () => {
    for (const url of [home+'/order-confirmation?token=secret',home+'/?email=private',home+'/#private123',home+'/?fbclid=foo%40bar', 'https://example.vercel.app/']) expect(safeMetaUrl(url)).toBe(false);
    expect(safeMetaUrl(home+'/',home+'/order-confirmation?token=secret')).toBe(false);
    expect(safeMetaUrl(home+'/', 'https://example.com/private?q=foo')).toBe(false);
  });
  it('validates opaque matching cookies', () => {
    expect(validMetaCookie('fb.1.1798189900000.123456','fbp')).toBeTruthy();
    expect(validMetaCookie('fb.1.1798189900000.ABC-def','fbc')).toBeTruthy();
    expect(validMetaCookie('private@example.com','fbp')).toBeUndefined();
  });
});
