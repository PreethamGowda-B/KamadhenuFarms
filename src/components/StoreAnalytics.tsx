'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ANALYTICS_CHOICE_KEY, analyticsPage, MEASUREMENT_ID, safeReferrer } from '../lib/store-analytics';

type Choice = 'allow' | 'deny' | 'unset';
type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  'ga-disable-G-D5QL787Y23'?: boolean;
};

const RESTRICTED_AD_CONSENT = {
  ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
} as const;

function disableAnalytics(w: AnalyticsWindow, revoke: boolean) {
  w['ga-disable-G-D5QL787Y23'] = true;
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
  const [origin, setOrigin] = useState('');
  const [choice, setChoice] = useState<Choice>('unset');
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const lastPage = useRef<string | null>(null);
  const configured = useRef(false);

  useEffect(() => {
    setOrigin(window.location.origin);
    try {
      const saved = localStorage.getItem(ANALYTICS_CHOICE_KEY);
      if (saved === 'allow' || saved === 'deny') setChoice(saved);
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
    }
  }, [origin, choice, pageLocation, pageTitle]);

  function choose(value: 'allow' | 'deny') {
    if (value === 'deny') disableAnalytics(window as AnalyticsWindow, true);
    try { localStorage.setItem(ANALYTICS_CHOICE_KEY, value); } catch { /* session only */ }
    setChoice(value);
    setPreferencesOpen(false);
  }

  if (!page) return null;
  return (
    <>
      <div className="bg-[#faf6ed] text-center px-4 py-2">
        <button type="button" className="text-xs text-[#62594a] underline underline-offset-2" onClick={() => setPreferencesOpen(true)}>
          Analytics preferences
        </button>
      </div>
      {(choice === 'unset' || preferencesOpen) && (
        <aside aria-label="Optional website analytics" className="fixed bottom-3 left-3 z-[9998] w-[calc(100%-3.5rem)] max-w-sm rounded-xl border border-[#e2d2b4] bg-white p-4 text-[#29241c] shadow-xl sm:bottom-5 sm:left-5">
          <h2 className="text-sm font-semibold">Help us improve your shopping experience</h2>
          <p className="mt-1 text-xs leading-relaxed text-[#62594a]">Optional analytics help us understand which products shoppers view. You can shop without allowing analytics. <a href="/privacy" className="underline">Privacy policy</a></p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => choose('allow')} className="rounded-lg border border-[#947238] px-3 py-2 text-xs font-semibold text-[#68491c]">Allow analytics</button>
            <button type="button" onClick={() => choose('deny')} className="rounded-lg border border-[#947238] px-3 py-2 text-xs font-semibold text-[#68491c]">Decline analytics</button>
          </div>
        </aside>
      )}
    </>
  );
}
