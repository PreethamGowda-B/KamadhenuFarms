'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { ANALYTICS_CHOICE_KEY, PREVIOUS_ANALYTICS_CHOICE_KEY, analyticsPage, MEASUREMENT_ID, safeReferrer } from '../lib/store-analytics';

import { ANALYTICS_CONTEXT_KEY, ANALYTICS_CONSENT_COOKIE, publicEvent, productView, isBusinessWhatsApp, parseAnalyticsContext } from '../lib/ecommerce-analytics';

import ConsentChoice from './ConsentChoice';
import { META_CONSENT_KEY } from '../lib/meta-pixel';
import { activateMeta, persistMarketingChoice, suspendMeta, trackMetaStoreEvent } from '../lib/meta-pixel-browser';

type Choice = 'allow' | 'deny' | 'unset';
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  'ga-disable-G-D5QL787Y23'?: boolean;
  khfTrackGaEvent?: (name: string, items?: unknown) => void;
  khfTrackStoreEvent?: (name: string, items?: unknown) => void;
};

const RESTRICTED_AD_CONSENT = {
  ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
} as const;

function persistConsent(choice: 'allow' | 'deny') {
  document.cookie = choice === 'allow'
    ? ANALYTICS_CONSENT_COOKIE + '=allow; Max-Age=31536000; Path=/; Secure; SameSite=Lax'
    : ANALYTICS_CONSENT_COOKIE + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
  if (choice === 'deny') {
    try { localStorage.removeItem(ANALYTICS_CONTEXT_KEY); } catch {}
  }
}

function rememberAnalyticsContext(w: AnalyticsWindow) {
  // gtag returns pseudonymous identifiers only after the consented tag initializes.
  if (!w.gtag) return;
  w.gtag('get', MEASUREMENT_ID, 'client_id', (clientId: unknown) => {
    w.gtag?.('get', MEASUREMENT_ID, 'session_id', (sessionId: unknown) => {
      try {
        if (localStorage.getItem(ANALYTICS_CHOICE_KEY) !== 'allow') return;
        const context = parseAnalyticsContext({ clientId, sessionId: Number(sessionId), capturedAt: Date.now() });
        if (context) localStorage.setItem(ANALYTICS_CONTEXT_KEY, JSON.stringify(context));
      } catch { /* Optional analytics context is unavailable. */ }
    });
  });
}

function disableAnalytics(w: AnalyticsWindow, revoke: boolean) {
  w['ga-disable-G-D5QL787Y23'] = true;
  if (revoke) {
    persistConsent('deny');
  }
  if (revoke && w.gtag) {
    w.gtag('consent', 'update', { ...RESTRICTED_AD_CONSENT, analytics_storage: 'denied' });
    // Remove this site's GA cookies when analytics consent is withdrawn.
    for (const cookie of document.cookie.split(';')) {
      const name = cookie.split('=')[0]?.trim();
      if (name !== '_ga' && !name?.startsWith('_ga_')) continue;
      document.cookie = `${name}=; Max-Age=0; path=/; Secure; SameSite=Lax`;
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.kamadhenuhoneyfarms.in; Secure; SameSite=Lax`;
    }
  }
}

export default function StoreAnalytics() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [origin, setOrigin] = useState('');
  const [choice, setChoice] = useState<Choice>('unset');
  const [marketing, setMarketing] = useState<Choice>('unset');
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [marketingError, setMarketingError] = useState(false);
  const lastPage = useRef<string | null>(null);
  const configured = useRef(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    try {
      const savedMarketing = localStorage.getItem(META_CONSENT_KEY);
      if (savedMarketing === 'allow' || savedMarketing === 'deny') setMarketing(savedMarketing);
      const saved = localStorage.getItem(ANALYTICS_CHOICE_KEY);
      if (saved === 'allow' || saved === 'deny') setChoice(saved);
      else if (localStorage.getItem(PREVIOUS_ANALYTICS_CHOICE_KEY) === 'deny') setChoice('deny');
      // Old permission covered page views only. Request fresh affirmative choice for ecommerce analytics.
    } catch { /* No persistent storage: wait for a session choice. */ }
  }, []);

  const page = analyticsPage(origin, pathname);
  const pageLocation = page?.page_location;
  const pageTitle = page?.page_title;
  useEffect(() => {
    if (!origin) return;
    const w = window as AnalyticsWindow;
    if (choice !== 'allow' || !pageLocation || !pageTitle) {
      disableAnalytics(w, choice === 'deny');
      lastPage.current = null;
      return;
    }
    persistConsent('allow');
    w['ga-disable-G-D5QL787Y23'] = false;
    if (!w.gtag) {
      w.dataLayer = w.dataLayer ?? [];
      w.gtag = function () { w.dataLayer?.push(arguments); };
      w.gtag('consent', 'default', { ...RESTRICTED_AD_CONSENT, analytics_storage: 'granted' });
      w.gtag('js', new Date());
      const script = document.createElement('script');
      script.id = 'khf-google-analytics';
      script.async = true;
      script.referrerPolicy = 'no-referrer';
      script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`;
      document.head.appendChild(script);
    }
    w.gtag('consent', 'update', { ...RESTRICTED_AD_CONSENT, analytics_storage: 'granted' });
    const params = {
      page_location: pageLocation, page_title: pageTitle, page_referrer: safeReferrer(document.referrer),
    };
    if (!configured.current) {
      w.gtag('config', MEASUREMENT_ID, { ...params, send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false });
      configured.current = true;
    }
    w.gtag('set', params);
    if (lastPage.current !== pageLocation) {
      w.gtag('event', 'page_view', { ...params, send_to: MEASUREMENT_ID });
      lastPage.current = pageLocation;
      const items = productView(pathname || '');
      const view = items && publicEvent('view_item', items);
      if (view) w.gtag('event', 'view_item', { ...view, ...params, send_to: MEASUREMENT_ID });
    }
    rememberAnalyticsContext(w);
    const track = (name: string, items?: unknown) => {
      if (!w.gtag || w['ga-disable-G-D5QL787Y23'] || !analyticsPage(w.location.origin, w.location.pathname)) return;
      try { if (localStorage.getItem(ANALYTICS_CHOICE_KEY) !== 'allow') return; } catch { return; }
      const event = publicEvent(name, items);
      if (event) {
        w.gtag('event', name, { ...event, ...params, send_to: MEASUREMENT_ID });
        if (name === 'begin_checkout') rememberAnalyticsContext(w);
      }
    };
    w.khfTrackGaEvent = track;
    const onWhatsApp = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const anchor = event.target.closest('a[href]');
      if (anchor instanceof HTMLAnchorElement && isBusinessWhatsApp(anchor.href)) track('whatsapp_click');
    };
    document.addEventListener('click', onWhatsApp, true);
    return () => {
      if (w.khfTrackGaEvent === track) delete w.khfTrackGaEvent;
      document.removeEventListener('click', onWhatsApp, true);
    };
  }, [origin, choice, pathname, pageLocation, pageTitle]);

  // Shared public storefront hook; Meta consent is independent of GA consent.
  useEffect(() => {
    const w = window as AnalyticsWindow;
    const track = (name: string, items?: unknown) => {
      try { w.khfTrackGaEvent?.(name, items); } catch {}
      try { trackMetaStoreEvent(name, items); } catch {}
    };
    w.khfTrackStoreEvent = track;
    const refresh = () => { try { activateMeta(); } catch {} };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== META_CONSENT_KEY && event.key !== null) return;
      try {
        const value = localStorage.getItem(META_CONSENT_KEY);
        setMarketing(value === 'allow' || value === 'deny' ? value : 'unset');
        refresh();
      } catch { suspendMeta(); }
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('hashchange', refresh);
    window.addEventListener('popstate', refresh);
    return () => {
      if (w.khfTrackStoreEvent === track) delete w.khfTrackStoreEvent;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('hashchange', refresh);
      window.removeEventListener('popstate', refresh);
      suspendMeta();
    };
  }, []);

  useEffect(() => {
    try { if (marketing === 'allow') activateMeta(); else suspendMeta(); } catch {}
  }, [marketing, pathname, search]);

  function chooseMarketing(value: 'allow' | 'deny') {
    const saved = persistMarketingChoice(value);
    setMarketingError(!saved);
    setMarketing(saved ? value : 'unset');
    // Retry activation even if Allow was already selected and the SDK failed to load.
    if (saved && value === 'allow') { try { activateMeta(); } catch {} }
  }

  function declineOptional() {
    choose('deny');
    chooseMarketing('deny');
    setPreferencesOpen(false);
  }

  function choose(value: 'allow' | 'deny') {
    if (value === 'deny') disableAnalytics(window as AnalyticsWindow, true);
    try { localStorage.setItem(ANALYTICS_CHOICE_KEY, value); } catch { /* session only */ }
    setChoice(value);
  }

  if (!page) return null;
  return (
    <>
      <div className="bg-[#faf6ed] text-center px-4 py-2">
        <button type="button" className="text-xs text-[#62594a] underline underline-offset-2" onClick={() => setPreferencesOpen(true)}>
          Privacy preferences
        </button>
      </div>
      {(choice === 'unset' || marketing === 'unset' || preferencesOpen) && (
        <aside aria-label="Optional analytics and advertising" className="fixed bottom-3 left-3 z-[9998] w-[calc(100%-3.5rem)] max-w-sm max-h-[50vh] overflow-y-auto rounded-xl border border-[#e2d2b4] bg-white p-4 text-[#29241c] shadow-xl sm:bottom-5 sm:left-5">
          <h2 className="text-sm font-semibold">Help us improve your shopping experience</h2>
          <p className="mt-1 text-xs leading-relaxed text-[#62594a]">Optional analytics measure product views, cart activity, WhatsApp clicks and completed purchases using pseudonymous order data. You can shop without allowing analytics. <a href="/privacy" className="underline">Privacy policy</a></p>
          <ConsentChoice kind="analytics" value={choice} onChoose={choose} />
          <h3 className="mt-3 text-sm font-semibold">Optional Facebook and Instagram advertising</h3>
          <p className="text-xs leading-relaxed text-[#62594a]">With your separate permission, Meta measures store visits, product interest, carts and paid orders using browser identifiers and purchase information. Your choice does not affect checkout.</p>
          <ConsentChoice kind="advertising" value={marketing} onChoose={chooseMarketing} />
          {marketingError && <p role="alert" className="mt-2 text-xs font-semibold text-red-800">Unable to save your advertising preference. Advertising is paused on this page. Please check your browser storage settings and try again.</p>}
          {choice === 'unset' || marketing === 'unset' ? (
            <p className="mt-3 text-xs text-[#62594a]">Choose Allow or Decline for each option to close this panel. The choices are independent.</p>
          ) : null}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={declineOptional} className="text-xs underline underline-offset-2 text-[#62594a]">Decline all optional tracking</button>
            {preferencesOpen && choice !== 'unset' && marketing !== 'unset' && (
              <button type="button" onClick={() => setPreferencesOpen(false)} className="rounded-lg border border-[#947238] px-3 py-2 text-xs font-semibold text-[#68491c]">Done</button>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
