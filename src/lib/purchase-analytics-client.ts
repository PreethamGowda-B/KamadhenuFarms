'use client';

import { META_CONSENT_KEY } from './meta-pixel';
import { ANALYTICS_CHOICE_KEY } from './store-analytics';
import { ANALYTICS_CONTEXT_KEY, STORE_ORIGIN, parseAnalyticsContext } from './ecommerce-analytics';

export async function reportConfirmedPurchase(orderNumber: string, token: string) {
  if (window.location.origin !== STORE_ORIGIN || window.location.pathname !== '/order-confirmation') return;
  void reportMetaPurchase(orderNumber, token);
  try {
    if (localStorage.getItem(ANALYTICS_CHOICE_KEY) !== 'allow') return;
    const context = parseAnalyticsContext(JSON.parse(localStorage.getItem(ANALYTICS_CONTEXT_KEY) || 'null'));
    if (!context || !orderNumber) return;
    const key = 'khf_ga4_purchase_sent_' + orderNumber;
    if (localStorage.getItem(key)) return;
    const response = await fetch('/api/analytics/purchase', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin', referrerPolicy: 'no-referrer',
      body: JSON.stringify({ orderNumber, token, context }),
      signal: AbortSignal.timeout(10000),
    });
    // Only record a completed submission, not missing config, pending payment or failed calls.
    if (response.ok) {
      const data = await response.json();
      if (data.sent === true) localStorage.setItem(key, '1');
    }
  } catch { /* Analytics must never interrupt checkout or invoice rendering. */ }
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
