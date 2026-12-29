'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { ANALYTICS_CHOICE_KEY, PREVIOUS_ANALYTICS_CHOICE_KEY, analyticsPage, MEASUREMENT_ID, safeReferrer, merchantAttributionLocation } from '../lib/store-analytics';

import { ANALYTICS_CONTEXT_KEY, ANALYTICS_CONSENT_COOKIE, ANALYTICS_CHECKOUT_CONTEXT_COOKIE, ANALYTICS_CHECKOUT_CONTEXT_PATH, CONTEXT_MAX_AGE_MS, encodeAnalyticsCheckoutContext, publicEvent, productView, isBusinessWhatsApp, parseAnalyticsContext } from '../lib/ecommerce-analytics';

import ConsentChoice from './ConsentChoice';
import { ShieldCheck, SlidersHorizontal } from 'lucide-react';
import './StoreConsent.css';
import { applyOptionalConsent } from '@/lib/optional-consent';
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
  try {
    document.cookie = choice === 'allow'
      ? ANALYTICS_CONSENT_COOKIE + '=allow; Max-Age=31536000; Path=/; Secure; SameSite=Lax'
      : ANALYTICS_CONSENT_COOKIE + '=; Max-Age=0; Path=/; Secure; SameSite=Lax';
  } catch { /* Browser blocks cookie storage; server-side tracking stays off. */ }
  if (choice === 'deny') {
    try { document.cookie = ANALYTICS_CHECKOUT_CONTEXT_COOKIE + '=; Max-Age=0; Path=' + ANALYTICS_CHECKOUT_CONTEXT_PATH + '; Secure; SameSite=Lax'; } catch {}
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
        if (context) {
          localStorage.setItem(ANALYTICS_CONTEXT_KEY, JSON.stringify(context));
          // Send only consented, recent GA session identifiers on the existing checkout
          // requests, so server reporting can survive the redirect or a closed receipt.
          const remaining = Math.floor((CONTEXT_MAX_AGE_MS - (Date.now() - context.sessionId * 1000)) / 1000);
          if (remaining > 0) document.cookie = ANALYTICS_CHECKOUT_CONTEXT_COOKIE + '=' +
            encodeAnalyticsCheckoutContext(context) + '; Max-Age=' + Math.min(86400, remaining) +
            '; Path=' + ANALYTICS_CHECKOUT_CONTEXT_PATH + '; Secure; SameSite=Lax';
        }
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
    try { for (const cookie of document.cookie.split(';')) {
      const name = cookie.split('=')[0]?.trim();
      if (name !== '_ga' && !name?.startsWith('_ga_')) continue;
      document.cookie = `${name}=; Max-Age=0; path=/; Secure; SameSite=Lax`;
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.kamadhenuhoneyfarms.in; Secure; SameSite=Lax`;
    } } catch { /* Storage may be blocked. */ }
  }
}

export default function StoreAnalytics({ preview = false }: { preview?: boolean }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const [origin, setOrigin] = useState('');
  const [choice, setChoice] = useState<Choice>('unset');
  const [marketing, setMarketing] = useState<Choice>('unset');
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [marketingError, setMarketingError] = useState(false);
  const [analyticsError, setAnalyticsError] = useState(false);
  const lastPage = useRef<string | null>(null);
  const configured = useRef(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    if (preview) {
      try {
        const a = sessionStorage.getItem('khf_preview_analytics');
        const m = sessionStorage.getItem('khf_preview_marketing');
        if (a === 'allow' || a === 'deny') setChoice(a);
        if (m === 'allow' || m === 'deny') setMarketing(m);
      } catch {}
      return;
    }
    try {
      const savedMarketing = localStorage.getItem(META_CONSENT_KEY);
      if (savedMarketing === 'allow' || savedMarketing === 'deny') setMarketing(savedMarketing);
      const saved = localStorage.getItem(ANALYTICS_CHOICE_KEY);
      if (saved === 'allow' || saved === 'deny') setChoice(saved);
      else if (localStorage.getItem(PREVIOUS_ANALYTICS_CHOICE_KEY) === 'deny') setChoice('deny');
      // Old permission covered page views only. Request fresh affirmative choice for ecommerce analytics.
    } catch { /* No persistent storage: wait for a session choice. */ }
  }, [preview]);

  const page = analyticsPage(preview && origin ? 'https://www.kamadhenuhoneyfarms.in' : origin, pathname);
  const pageLocation = page?.page_location;
  const pageTitle = page?.page_title;
  useEffect(() => {
    if (!origin || preview) return;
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
      page_location: merchantAttributionLocation(pageLocation, search), page_title: pageTitle, page_referrer: safeReferrer(document.referrer),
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
  }, [origin, choice, pathname, pageLocation, pageTitle, preview, search]);

  // Shared public storefront hook; Meta consent is independent of GA consent.
  useEffect(() => {
    if (preview) return;
    const w = window as AnalyticsWindow;
    const track = (name: string, items?: unknown) => {
      try { w.khfTrackGaEvent?.(name, items); } catch {}
      try { trackMetaStoreEvent(name, items); } catch {}
    };
    w.khfTrackStoreEvent = track;
    const refresh = () => { try { activateMeta(); } catch {} };
    const onStorage = (event: StorageEvent) => {
      if (event.key === ANALYTICS_CHOICE_KEY || event.key === null) {
        try {
          const analytics = localStorage.getItem(ANALYTICS_CHOICE_KEY);
          setChoice(analytics === 'allow' || analytics === 'deny' ? analytics : 'unset');
          if (analytics !== 'allow') disableAnalytics(window as AnalyticsWindow, true);
        } catch { disableAnalytics(window as AnalyticsWindow, true); setChoice('unset'); }
      }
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
  }, [preview]);

  useEffect(() => {
    if (preview) return;
    try { if (marketing === 'allow') activateMeta(); else suspendMeta(); } catch {}
  }, [marketing, pathname, search, preview]);

  function chooseMarketing(value: 'allow' | 'deny') {
    if (preview) { try { sessionStorage.setItem('khf_preview_marketing', value); } catch {} setMarketing(value); return; }
    const saved = persistMarketingChoice(value);
    setMarketingError(!saved && value === 'allow');
    setMarketing(value === 'deny' ? 'deny' : saved ? value : 'unset');
    // Retry activation even if Allow was already selected and the SDK failed to load.
    if (saved && value === 'allow') { try { activateMeta(); } catch {} }
  }

  function acceptOptional() {
    applyOptionalConsent('allow', choose, chooseMarketing);
    setPreferencesOpen(false);
  }

  function declineOptional() {
    applyOptionalConsent('deny', choose, chooseMarketing);
    setPreferencesOpen(false);
  }

  function choose(value: 'allow' | 'deny') {
    if (preview) { try { sessionStorage.setItem('khf_preview_analytics', value); } catch {} setChoice(value); return; }
    if (value === 'deny') disableAnalytics(window as AnalyticsWindow, true);
    let saved = false;
    try { localStorage.setItem(ANALYTICS_CHOICE_KEY, value); saved = localStorage.getItem(ANALYTICS_CHOICE_KEY) === value; } catch { /* Fail closed. */ }
    setAnalyticsError(!saved && value === 'allow');
    if (!saved && value === 'allow') disableAnalytics(window as AnalyticsWindow, true);
    setChoice(value === 'deny' ? 'deny' : saved ? value : 'unset');
  }

  if (!page) return null;
  const needsChoice = choice === 'unset' || marketing === 'unset';
  return (
    <>
      <div className="bg-[#faf6ed] text-center px-4 py-2">
        <button type="button" className="text-xs text-[#62594a] underline underline-offset-2" onClick={() => setPreferencesOpen(true)}>
          Privacy preferences
        </button>
      </div>
      {(needsChoice || preferencesOpen) && (
        <aside aria-label="Cookie preferences" className="khf-consent-banner" data-expanded={preferencesOpen ? 'true' : 'false'}>
          <div className="khf-consent-heading">
            <div className="khf-consent-icon"><ShieldCheck size={17} strokeWidth={1.7} /></div>
            <div>
              <h2>Your privacy matters</h2>
              <p className="khf-consent-caption">Kamadhenu Honey Farms</p>
            </div>
          </div>
          <p className="khf-consent-description">We use optional Google Analytics and Meta advertising cookies to improve your shopping experience and measure ads. You can shop without them. <a href="/privacy">Privacy policy</a></p>
          {preferencesOpen && (
            <div className="khf-consent-options">
              <div><h3>Essential</h3><p>Required for cart, secure checkout and account access.</p><span className="khf-consent-essential">Always active</span></div>
              <div><h3>Analytics</h3><p>Measures shop visits, product interest, carts and purchases.</p><ConsentChoice kind="analytics" value={choice} onChoose={choose}/></div>
              <div><h3>Advertising</h3><p>Measures Facebook and Instagram advertising using browser and purchase information.</p><ConsentChoice kind="advertising" value={marketing} onChoose={chooseMarketing}/></div>
            </div>
          )}
          {(marketingError || analyticsError) && <p role="alert" className="khf-consent-error">Your browser could not save an optional preference. Tracking remains paused for that preference.</p>}
          <div className="khf-consent-actions">
            <button type="button" onClick={declineOptional} className="khf-consent-decline">Decline all</button>
            <button type="button" onClick={acceptOptional} className="khf-consent-accept">Accept all</button>
          </div>
          <button type="button" className="khf-consent-settings" onClick={() => setPreferencesOpen(!preferencesOpen)}><SlidersHorizontal size={13}/>{preferencesOpen ? (needsChoice ? 'Back to quick choices' : 'Done') : 'Manage preferences'}</button>
        </aside>
      )}
    </>
  );
}
