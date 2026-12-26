import { publicEvent } from './ecommerce-analytics';
import { analyticsPage } from './store-analytics';

export const META_PIXEL_ID = '1543505327593335';
export const META_CONSENT_KEY = 'khf_meta_marketing_choice_v1';
export const META_CONSENT_COOKIE = 'khf_meta_marketing_consent_v1';

// Meta's SDK reads URLs itself. Do not initialize on private routes, arbitrary
// query strings, or a referrer containing customer/order information.
export function safeMetaUrl(raw: string, referrer = ''): boolean {
  try {
    const url = new URL(raw);
    if (!analyticsPage(url.origin, url.pathname) || url.username || url.password) return false;
    if (url.hash && !/^#(?:home|products|about|gallery|reviews|contact|faq|shop|testimonials)$/.test(url.hash)) return false;
    for (const [key, value] of url.searchParams) {
      if (key !== 'fbclid' || !/^[a-zA-Z0-9_-]{1,500}$/.test(value)) return false;
    }
    if (!referrer) return true;
    const ref = new URL(referrer);
    if (ref.origin === url.origin) return safeMetaUrl(referrer);
    return ['http:', 'https:'].includes(ref.protocol) && ref.pathname === '/' && !ref.search && !ref.hash && !ref.username && !ref.password;
  } catch { return false; }
}

export function metaStoreEvent(name: string, items: unknown) {
  const events: Record<string, string> = {
    view_item: 'ViewContent', add_to_cart: 'AddToCart', begin_checkout: 'InitiateCheckout',
  };
  if (!Object.hasOwn(events, name)) return null;
  const data = publicEvent(name, items);
  if (!data || !('items' in data) || !data.items) return null;
  // Only the six currently listed variants are eligible.
  if (data.items.some(item => !/^p[12]-(250g|500g|1kg)$/.test(item.item_id))) return null;
  return {
    name: events[name],
    params: {
      currency: 'INR', value: data.value, content_type: 'product',
      content_ids: [...new Set(data.items.map(item => item.item_id))],
      contents: data.items.map(item => ({ id: item.item_id, quantity: item.quantity, item_price: item.price })),
      num_items: data.items.reduce((sum, item) => sum + item.quantity, 0),
    },
  };
}

export function validMetaCookie(value: string | undefined, kind: 'fbp' | 'fbc') {
  if (!value || value.length > 600) return undefined;
  const pattern = kind === 'fbp' ? /^fb\.\d{1,3}\.\d{10,16}\.\d{1,30}$/ : /^fb\.\d{1,3}\.\d{10,16}\.[A-Za-z0-9_-]{1,500}$/;
  return pattern.test(value) ? value : undefined;
}
