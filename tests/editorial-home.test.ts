import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');
const page = readFileSync('src/app/page.tsx', 'utf8');
const css = readFileSync('public/premium-editorial-v3.css', 'utf8');

describe('editorial premium homepage', () => {
  it('places the live honey shop ahead of heritage and farm storytelling', () => {
    const hero = html.indexOf('id="home"');
    const products = html.indexOf('id="products"');
    const grid = html.indexOf('id="productGrid"');
    const marquee = html.indexOf('class="announcement-marquee-wrapper heavy-premium-launch"');
    const discovery = html.indexOf('class="editorial-discovery"');
    const heritage = html.indexOf('class="decade-trust-crest"');
    const about = html.indexOf('id="about"');
    expect([hero, products, grid, marquee, discovery, heritage, about].every((v) => v >= 0)).toBe(true);
    expect([hero, products, grid, marquee, discovery, heritage, about]).toEqual(
      [hero, products, grid, marquee, discovery, heritage, about].sort((a, b) => a - b),
    );
  });

  it('preserves the storefront product controls, reward handlers and target anchors', () => {
    for (const id of ['mainHeader', 'productSearch', 'pincodeEstimatorCard', 'estimatorPincodeInput', 'btnCheckPincode', 'estimatorResultBox', 'productGrid', 'heroTreasureMedia', 'secretTreasureCard', 'treasureCardFront', 'treasureCardBack', 'treasureScratchCanvas', 'treasureQuickRevealBtn', 'bulkOrderEnquiryBtn', 'gallery']) {
      expect(html.match(new RegExp('id="' + id + '"', 'g'))).toHaveLength(1);
    }
    expect(html).toContain('href="#products"');
    expect(html).toContain('aria-controls="treasureCardBack"');
    const script = html.match(/src="(script\.js\?v=[^"]+)"/)?.[1];
    expect(script).toBeTruthy();
    expect(page).toContain(`src="/${script}" defer`);
    expect(page).toContain(`rel="preload" as="script" href="/${script}"`);
    expect(page).toContain('/farm-reel-dock.css?v=1');
    expect(page).toContain('/premium-editorial-v3.css?v=1');
  });

  it('uses the same branded image on desktop and mobile and preserves experience links', () => {
    expect(html.match(/src="\/assets\/opt\/raw_honey_banner\.webp"/g)).toHaveLength(2);
    for (const view of ['guide', 'gift', 'trace', 'club']) expect(html).toContain('/experience?view=' + view);
    expect(css).toContain('@media (max-width: 768px)');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });
});
