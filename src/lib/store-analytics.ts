export const MEASUREMENT_ID = 'G-D5QL787Y23';
export const ANALYTICS_CHOICE_KEY = 'khf_analytics_choice_v2';
export const PREVIOUS_ANALYTICS_CHOICE_KEY = 'khf_analytics_choice_v1';
const STORE_ORIGIN = 'https://www.kamadhenuhoneyfarms.in';

export function analyticsPage(origin: string, pathname: string | null) {
  if (origin !== STORE_ORIGIN || !pathname) return null;
  if (pathname === '/') return { page_location: STORE_ORIGIN + '/', page_title: 'Kamadhenu Honey Farms' };
  if (pathname === '/honey-in-bangalore') return { page_location: STORE_ORIGIN + pathname, page_title: 'Honey in Bengaluru | Kamadhenu Honey Farms' };
  const product = /^\/products\/(pure-raw-honey|dry-fruits-honey)\/(250g|500g|1kg)$/.exec(pathname);
  if (!product) return null;
  const name = product[1] === 'pure-raw-honey' ? 'Pure Raw Honey' : 'Dry Fruits Honey';
  return { page_location: STORE_ORIGIN + pathname, page_title: `${name} - ${product[2]}` };
}

export function safeReferrer(referrer: string) {
  try {
    const url = new URL(referrer);
    return ['http:', 'https:'].includes(url.protocol) ? url.origin + '/' : '';
  } catch {
    return '';
  }
}

// Merchant Center free-listing attribution is an analytics-only parameter.
// Preserve only one well-formed srsltid and the documented Universal Cart tag;
// arbitrary URL parameters, order references, and fragments are never sent.
export function merchantAttributionLocation(pageLocation: string, search: string) {
  const params = new URLSearchParams(search);
  const ids = params.getAll('srsltid');
  const content = params.getAll('utm_content');
  const safe = new URLSearchParams();
  if (ids.length === 1 && /^[A-Za-z0-9_-]{1,500}$/.test(ids[0])) safe.set('srsltid', ids[0]);
  if (content.length === 1 && content[0] === 'universal_cart') safe.set('utm_content', 'universal_cart');
  const query = safe.toString();
  return query ? pageLocation + '?' + query : pageLocation;
}
