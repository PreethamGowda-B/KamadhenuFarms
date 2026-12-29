'use client';

import { META_CONSENT_KEY } from './meta-pixel';
import { ANALYTICS_CHOICE_KEY } from './store-analytics';
import { ANALYTICS_CONTEXT_KEY, STORE_ORIGIN, parseAnalyticsContext } from './ecommerce-analytics';

const inFlight = new Set<string>();

export async function reportConfirmedPurchase(orderNumber: string, token: string) {
  if (window.location.origin !== STORE_ORIGIN || window.location.pathname !== '/order-confirmation') return;
  void reportMetaPurchase(orderNumber, token);
  if (!orderNumber || inFlight.has(orderNumber)) return;
  inFlight.add(orderNumber);
  try {
    if (localStorage.getItem(ANALYTICS_CHOICE_KEY) !== 'allow') return;
    const context = parseAnalyticsContext(JSON.parse(localStorage.getItem(ANALYTICS_CONTEXT_KEY) || 'null'));
    if (!context) return;
    const key = 'khf_ga4_purchase_sent_' + orderNumber;
    if (localStorage.getItem(key)) return;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (localStorage.getItem(ANALYTICS_CHOICE_KEY) !== 'allow' ||
          window.location.origin !== STORE_ORIGIN || window.location.pathname !== '/order-confirmation') return;
      let retryDelay = 0;
      try {
        const response = await fetch('/api/analytics/purchase', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin', referrerPolicy: 'no-referrer',
          body: JSON.stringify({ orderNumber, token, context }),
          keepalive: true, signal: AbortSignal.timeout(10000),
        });
        if (response.ok) {
          const data = await response.json();
          if (data.sent === true) localStorage.setItem(key, '1');
          return;
        }
        // The verification/return backup may own the claim while the receipt loads.
        // Allow one bounded retry after its delivery timeout, in case it released the claim.
        retryDelay = response.status === 409 ? 8000 : [500, 502].includes(response.status) ? 2000 : 0;
      } catch { retryDelay = 2000; }
      if (!retryDelay || attempt > 0) return;
      await new Promise(resolve => setTimeout(resolve, retryDelay));
    }
  } catch { /* Analytics must never interrupt checkout or invoice rendering. */ }
  finally { inFlight.delete(orderNumber); }
}

// Separate marketing consent ensures GA choices do not enable Meta (or vice versa).
async function reportMetaPurchase(orderNumber: string, token: string) {
  try {
    if (localStorage.getItem(META_CONSENT_KEY) !== 'allow' || !orderNumber) return;
    const key = 'khf_meta_purchase_sent_' + orderNumber;
    if (localStorage.getItem(key)) return;
    const response = await fetch('/api/analytics/meta-purchase', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin', referrerPolicy: 'no-referrer',
      body: JSON.stringify({ orderNumber, token }), signal: AbortSignal.timeout(10000),
    });
    if (response.ok && (await response.json()).sent === true) localStorage.setItem(key, '1');
  } catch { /* Marketing must never interrupt checkout. */ }
}
