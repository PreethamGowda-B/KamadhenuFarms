import { describe, expect, it } from 'vitest';
import sitemap from '../app/sitemap';
import { merchantOffers, MERCHANT_ORIGIN } from './merchant-catalog';

describe('public SEO sitemap', () => {
  it('includes the homepage, verified public pages and every merchant-ready product variant', () => {
    const urls = sitemap().map(({ url }) => url);
    for (const path of ['/', '/shipping-policy', '/refund-policy', '/privacy', '/terms', '/careers']) {
      expect(urls).toContain(new URL(path, MERCHANT_ORIGIN).href);
    }
    for (const offer of merchantOffers([])) {
      if (offer.pendingPhotoReview) expect(urls).not.toContain(offer.link);
      else expect(urls).toContain(offer.link);
    }
  });

  it('includes only unique HTTPS canonical URLs with no private or transient routes', () => {
    const urls = sitemap().map(({ url }) => url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) {
      const parsed = new URL(url);
      expect(parsed.origin).toBe(MERCHANT_ORIGIN);
      expect(parsed.search).toBe('');
      expect(parsed.hash).toBe('');
      expect(parsed.pathname).not.toMatch(/^\/(?:admin|api|checkout|cart|track-order|account)(?:\/|$)/);
    }
  });
});
