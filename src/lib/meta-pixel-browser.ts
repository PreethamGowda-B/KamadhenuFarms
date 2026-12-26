import { productView } from './ecommerce-analytics';
import { META_CONSENT_KEY, META_CONSENT_COOKIE, META_PIXEL_ID, metaStoreEvent, safeMetaUrl } from './meta-pixel';

type Pixel = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[]; push?: Pixel; loaded?: boolean; version?: string; disablePushState?: boolean;
};
type MetaWindow = Window & { fbq?: Pixel; _fbq?: Pixel };
let initialized = false;
let active = false;
let lastPage = '';
let loading = false;
let sdkReady = false;
let consentStorageFailed = false;
type StorePayload = NonNullable<ReturnType<typeof metaStoreEvent>>;
let pendingEvents: Array<{ page: string; event: StorePayload }> = [];

export function marketingAllowed() {
  try { return !consentStorageFailed && localStorage.getItem(META_CONSENT_KEY) === 'allow'; } catch { return false; }
}

export function persistMarketingChoice(choice: 'allow' | 'deny') {
  let saved = false;
  try {
    localStorage.setItem(META_CONSENT_KEY, choice);
    saved = localStorage.getItem(META_CONSENT_KEY) === choice;
  } catch { /* Browser storage unavailable. Fail closed. */ }
  consentStorageFailed = !saved;
  try {
    document.cookie = META_CONSENT_COOKIE + (choice === 'allow' && saved
      ? '=allow; Max-Age=31536000; Path=/; Secure; SameSite=Lax'
      : '=; Max-Age=0; Path=/; Secure; SameSite=Lax');
  } catch { /* Server-side consent is unavailable when cookies are blocked. */ }
  if (choice === 'deny' || !saved) {
    suspendMeta();
    for (const name of ['_fbp', '_fbc']) {
      try {
        document.cookie = name + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
        document.cookie = name + '=; Max-Age=0; Path=/; Domain=.kamadhenuhoneyfarms.in; Secure; SameSite=Lax';
      } catch {}
    }
  }
  return saved;
}

function eligible() { return marketingAllowed() && safeMetaUrl(location.href, document.referrer); }

export function suspendMeta() {
  if (active) (window as MetaWindow).fbq?.('consent', 'revoke');
  active = false;
  lastPage = '';
  pendingEvents = [];
}

export function activateMeta() {
  if (!eligible()) { suspendMeta(); return; }
  const w = window as MetaWindow;
  if (!initialized) {
    if (sdkReady && w.fbq) {
      w.fbq('consent', 'grant');
      w.fbq('set', 'autoConfig', false, META_PIXEL_ID);
      w.fbq('init', META_PIXEL_ID);
      initialized = active = true;
      activateMeta();
      return;
    }
    if (loading || w.fbq) return; // Avoid hijacking an existing/foreign Pixel.
    const fbq: Pixel = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod.apply(fbq, args);
      else fbq.queue.push(args);
    } as Pixel;
    fbq.queue = []; fbq.loaded = true; fbq.version = '2.0'; fbq.push = fbq;
    fbq.disablePushState = true;
    w.fbq = w._fbq = fbq;
    loading = true;
    const script = document.createElement('script');
    script.async = true; script.id = 'khf-meta-pixel'; script.referrerPolicy = 'no-referrer';
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    script.onload = () => {
      loading = false;
      // It may finish loading after a visitor leaves the shop or withdraws consent.
      sdkReady = true;
      if (!eligible()) { pendingEvents = []; fbq('consent', 'revoke'); return; }
      activateMeta();
    };
    script.onerror = () => {
      loading = false;
      pendingEvents = [];
      script.remove();
      if (w.fbq === fbq) { delete w.fbq; delete w._fbq; }
    };
    document.head.appendChild(script);
    return;
  }
  if (!active) { w.fbq?.('consent', 'grant'); active = true; }
  const page = location.origin + location.pathname;
  if (lastPage !== page) {
    lastPage = page;
    w.fbq?.('trackSingle', META_PIXEL_ID, 'PageView');
    const items = productView(location.pathname);
    if (items) trackMetaStoreEvent('view_item', items);
  }
  const queued = pendingEvents;
  pendingEvents = [];
  for (const entry of queued) {
    if (entry.page === location.href && eligible()) w.fbq?.('trackSingle', META_PIXEL_ID, entry.event.name, entry.event.params);
  }
}

export function trackMetaStoreEvent(name: string, items: unknown) {
  if (!eligible()) { suspendMeta(); return; }
  const event = metaStoreEvent(name, items);
  if (!event) return;
  if (!active || !initialized) {
    // On merchant Buy Now the user action may happen before the asynchronous
    // Pixel finishes loading. Keep only bounded, sanitized events in memory.
    if (pendingEvents.length < 20) pendingEvents.push({page: location.href, event});
    activateMeta();
    return;
  }
  (window as MetaWindow).fbq?.('trackSingle', META_PIXEL_ID, event.name, event.params);
}
