'use client';

import { useEffect } from 'react';
import { REVIEW_ORIGIN, type ReviewOptIn } from '@/lib/google-customer-reviews';

type Gapi = { load: (name: string, callback: () => void) => void; surveyoptin?: { render: (params: ReviewOptIn) => void } };
const rendered = new Set<string>();

export default function GoogleCustomerReviewOptIn({ orderNumber }: { orderNumber: string }) {
  useEffect(() => {
    if (window.location.origin !== REVIEW_ORIGIN || window.location.pathname !== '/order-confirmation' || rendered.has(orderNumber)) return;
    const key = 'khf-google-review:' + orderNumber;
    try { if (sessionStorage.getItem(key)) return; } catch {}
    let stopped = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let script: HTMLScriptElement | undefined;
    const controller = new AbortController();
    const run = async (attempt = 0) => {
      try {
        const res = await fetch('/api/customer-reviews/opt-in', { method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderNumber }),
          cache: 'no-store', signal: controller.signal });
        // The existing verification flow may still be attaching the order cookie.
        if (!stopped && res.status === 403 && attempt === 0) { retry = setTimeout(() => void run(1), 2500); return; }
        if (!res.ok || stopped) return;
        const { optIn } = await res.json() as { optIn: ReviewOptIn | null };
        if (!optIn || optIn.order_id !== orderNumber || stopped || rendered.has(orderNumber)) return;

        // The API has independently proved cookie ownership. Remove the private
        // access token and other payment-return query values before third-party JS.
        const clean = new URL('/order-confirmation', window.location.origin);
        clean.searchParams.set('orderNumber', orderNumber);
        window.history.replaceState(window.history.state, '', clean.pathname + clean.search);
        const g = () => (window as Window & { gapi?: Gapi }).gapi;
        const render = () => {
          if (stopped || rendered.has(orderNumber) || !g()) return;
          g()?.load('surveyoptin', () => {
            if (stopped || rendered.has(orderNumber) || !g()?.surveyoptin) return;
            try {
              g()?.surveyoptin?.render(optIn);
              rendered.add(orderNumber);
              try { sessionStorage.setItem(key, '1'); } catch {}
            } catch { /* receipt remains usable */ }
          });
        };
        if (g()) { render(); return; }
        script = document.createElement('script');
        script.src = 'https://apis.google.com/js/platform.js';
        script.async = true;
        script.referrerPolicy = 'no-referrer';
        script.onload = render;
        document.body.appendChild(script);
      } catch { /* Ad blockers, network errors and disabled surveys are non-fatal. */ }
    };
    void run();
    return () => { stopped = true; controller.abort(); if (retry) clearTimeout(retry); if (script) { script.onload = null; script.remove(); } };
  }, [orderNumber]);
  return null;
}
