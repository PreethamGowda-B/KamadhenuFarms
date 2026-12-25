import { describe, it, expect } from 'vitest';
import { analyticsPage, safeReferrer, MEASUREMENT_ID } from './store-analytics';
const origin = 'https://www.kamadhenuhoneyfarms.in';

describe('store analytics privacy boundary', () => {
  it('uses the existing measurement ID and tracks only canonical storefront and listed product URLs', () => {
    expect(MEASUREMENT_ID).toBe('G-D5QL787Y23');
    expect(analyticsPage(origin, '/')).toEqual({ page_location: origin + '/', page_title: 'Kamadhenu Honey Farms' });
    expect(analyticsPage(origin, '/products/pure-raw-honey/500g')).toEqual({ page_location: origin + '/products/pure-raw-honey/500g', page_title: 'Pure Raw Honey - 500g' });
  });
  it('excludes previews, admin, checkout, tracking and unexpected URL paths', () => {
    expect(analyticsPage('https://merchant-preview.vercel.app', '/')).toBeNull();
    for (const path of ['/admin', '/checkout', '/track-order', '/account', '/api/orders', '/products/pure-raw-honey/secret', '/?email=somebody@example.com']) expect(analyticsPage(origin, path)).toBeNull();
  });
  it('does not retain referrer credentials, paths, query strings or fragments', () => {
    expect(safeReferrer('https://user:secret@example.com/order?email=x@example.com#token')).toBe('https://example.com/');
    expect(safeReferrer('javascript:alert(1)')).toBe('');
    expect(safeReferrer('')).toBe('');
  });
});
