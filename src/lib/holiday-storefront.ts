import { FESTIVE_SEASON } from './festive-season';

const mobileQuery = '(max-width: 539px), (max-width: 760px) and (min-height: 501px)';
const mobilePhoto = '/assets/holiday-mobile.webp?v=3';
const desktopPhoto = '/assets/holiday.webp?v=3';

// Runs in the document head before the browser can paint either homepage.
// Read the same schedule as checkout, even when the HTML was cached days ago.
export const selectStorefrontTheme = `(() => {
  const root = document.documentElement;
  const { festiveCode, festiveStart, festiveEnd } = root.dataset;
  const now = Date.now();
  if (festiveCode && location.pathname === '/' &&
      now >= Date.parse(festiveStart) && now < Date.parse(festiveEnd)) {
    root.dataset.festiveActive = 'true';
    const image = document.createElement('link');
    image.rel = 'preload';
    image.as = 'image';
    image.fetchPriority = 'high';
    image.href = matchMedia('${mobileQuery}').matches ? '${mobilePhoto}' : '${desktopPhoto}';
    document.head.appendChild(image);
  }
})();`;

// Keep the homepage static. Both themes are in the initial HTML and CSS exposes
// only the active one. No delayed hero insertion or React-owned node replacement.
export function withHolidayStorefront(html: string) {
  if (!FESTIVE_SEASON.enabled) return html;
  const festivePercent = FESTIVE_SEASON.percent;
  const until = new Intl.DateTimeFormat('en-IN', {
    month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata',
  }).format(Date.parse(FESTIVE_SEASON.endsAt) - 1);
  function insert(anchor: string | RegExp, name: string, content: string) {
    html = html.replace(anchor, tag => tag + `<div data-holiday-static class="${name}">${content}</div>`);
  }

  const icon = (path: string) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
  const star = icon('M12 1v22M2.5 6.5l19 11m0-11-19 11M9 3l3 3 3-3M9 21l3-3 3 3M3 10l4-1-1-4m12 0-1 4 4 1M3 14l4 1-1 4m12 0-1-4 4-1');
  const gift = icon('M3 8h18v4H3zM5 12v9h14v-9m-7-4v13M12 8C2 8 5 1 8 3q2 0 4 5zm0 0c10 0 7-7 4-5q-2 0-4 5z');
  const bee = icon('M12 7c-3-1-5 3-4 8q1 4 4 7 3-3 4-7c1-5-1-9-4-8ZM8 12q4 2 8 0M8 15q4 2 8 0M9 18q3 2 6 0M9 9C6 1 0 3 1 9q1 4 7 4M15 9c3-8 9-6 8 0q-1 4-7 4M11 7q0-4-2-5m4 5q0-4 2-5M7 13C0 16 5 21 8 16m9-3c7 3 2 8-1 3');
  insert('<header id="mainHeader">', 'winter-offer',
    `<a href="#products">${gift} <strong>${festivePercent}% off every jar</strong><span>·</span> Applied in your cart</a>`);
  insert('id="headerLogo">', 'winter-bee', bee);
  insert('<div class="mobile-bar-icon-wrap">', 'winter-shop', gift);
  insert('<div class="toggle-summary-left">', 'winter-shop', gift);
  insert(/<a href="tel:[^"]+" class="btn btn-gold"[^>]*>/, 'winter-call',
    icon('M6 3H3Q1 11 9 17q6 5 11 4l1-4-5-3-3 2q-4-2-6-6l2-3z'));
  insert('<section class="hero" id="home">', 'winter-hero', `
    <picture>
      <source media="${mobileQuery}" srcset="${mobilePhoto}">
      <img src="${desktopPhoto}" alt="Kamadhenu raw honey and dry fruits honey with a Christmas gift" loading="lazy" fetchpriority="high">
    </picture>
    <div class="winter-copy">
      <p class="winter-eyebrow">${star} Christmas &amp; New Year</p>
      <h1>A season of<br><em>sweetness<svg aria-hidden="true" viewBox="0 0 370 30"><path d="M2 24Q140 0 339 16Q353 19 309 19Q143 8 2 24" fill="currentColor"/><path d="M350 0q1 14 15 15-14 1-15 15-1-14-15-15 14-1 15-15" fill="currentColor"/></svg></em></h1>
      <p class="winter-desc">Share pure, raw honey from our family farm.<br>Enjoy <strong>${festivePercent}% off</strong> every size through ${until}.</p>
      <div class="winter-links">
        <a href="#products">Shop honey ${icon('M2 12h19m-7-7 7 7-7 7')}</a>
        <a href="/experience?view=gift">${gift} Build a gift box</a>
      </div>
    </div>`);
  insert('<section class="premium-trust-bar">', 'winter-origin', [
    [bee, 'Direct from our hives'],
    [icon('M12 2C9 7 4.5 11 4.5 15a7.5 7.5 0 0 0 15 0c0-4-4.5-8-7.5-13zM8 15q0 3 3 4'), 'Raw & unheated'],
    [icon('M3 21 15 9M6 18C-1 7 11 6 21 3c0 10-3 20-15 15z'), 'No added sugar'],
    [icon('M12 22s8-8 8-13a8 8 0 1 0-16 0c0 5 8 13 8 13zM9 9a3 3 0 1 0 6 0 3 3 0 0 0-6 0'), 'Thavarekere, Karnataka'],
  ].map(([symbol, label]) => `<span>${symbol}${label}</span>`).join(''));
  insert(/<div class="products-header [^"]*">/, 'winter-ribbon',
    `<span>${bee}</span><h2>The holiday <em>collection</em></h2>`);
  insert('<div class="cart-scroll-body">', 'winter-note',
    `${gift}<div><strong>${festivePercent}% holiday savings</strong><small>Another code will replace this offer.</small></div>`);
  insert('id="checkoutSummaryCard">', 'winter-check',
    `${gift} Holiday savings · ${festivePercent}% off`);

  return html
    .replace('Careers 🍯', 'Careers<span data-regular-only> 🍯</span>')
    .replace('Premium Secure Checkout', '<span data-regular-only>Premium Secure Checkout</span><span data-holiday-static>Secure checkout</span>')
    .replace(/<img src="\/assets\/opt\/raw_honey_banner\.webp"/g, '$& loading="lazy"');
}
