'use client';

import { ANALYTICS_CHOICE_KEY } from './store-analytics';
import { ANALYTICS_CONTEXT_KEY, STORE_ORIGIN, parseAnalyticsContext } from './ecommerce-analytics';

export async function reportConfirmedPurchase(orderNumber: string, token: string) {
  if (window.location.origin !== STORE_ORIGIN || window.location.pathname !== '/order-confirmation') return;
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
