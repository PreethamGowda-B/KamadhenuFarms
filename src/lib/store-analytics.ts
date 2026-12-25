export const MEASUREMENT_ID = 'G-D5QL787Y23';
export const ANALYTICS_CHOICE_KEY = 'khf_analytics_choice_v2';
export const PREVIOUS_ANALYTICS_CHOICE_KEY = 'khf_analytics_choice_v1';
const STORE_ORIGIN = 'https://www.kamadhenuhoneyfarms.in';

export function analyticsPage(origin: string, pathname: string | null) {
  if (origin !== STORE_ORIGIN || !pathname) return null;
  if (pathname === '/') return { page_location: STORE_ORIGIN + '/', page_title: 'Kamadhenu Honey Farms' };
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
