# Google Analytics ecommerce for Kamadhenu Farms

Uses the existing GA4 web stream G-D5QL787Y23 and its public product IDs.
The optional ecommerce consent is versioned separately from the earlier page-view consent:
old declines are preserved and old allows require a fresh opt-in. Keep Enhanced Measurement
off, to prevent automatic form/link collection. Advertising consent stays denied.

## Enable purchase delivery
1. In GA4 Admin, open Data streams > Kamadhenu Website > Measurement Protocol API secrets.
2. Create a secret for purchase collection.
3. In the Vercel project, set the Production-only server environment variable
   GA4_MEASUREMENT_API_SECRET. Do not use a NEXT_PUBLIC_ prefix or commit this secret.
4. Redeploy production after setting the environment variable.

Public events: view_item, add_to_cart, remove_from_cart, view_cart, begin_checkout and
whatsapp_click (clicks, not confirmed messages); only explicit consent and the canonical
site origin allow these. The purchase endpoint and verification backup are disabled in preview, sandbox and when
the secret is missing. It uses the existing consented GA client/session IDs, independently
checks the order owner, recent verified fully paid Cashfree order and authoritative items
and totals. It transmits only public SKUs, quantities, net merchandise value, shipping
and a stable hashed transaction ID. The tag is not loaded on the private confirmation page.

A short-lived, consented first-party cookie restricted to /api/checkout carries the
same pseudonymous GA context. Customer-authorized successful Cashfree return/verify
calls schedule a non-blocking server backup, even when the receipt page is closed.
The receipt's own report remains a fallback, with one bounded retry if another claim
is in flight or delivery temporarily fails. Both use the same hashed transaction ID
and distributed idempotency key. Consent withdrawal removes both context stores.

Only recent orders with matching verified Cashfree payment identifiers are eligible.
Partial COD, failed, refunded/cancelled and unsupported orders are excluded. Fully
paid COD requires a recorded balance collection within the reporting window.
Offline/admin-only settlements, customers who decline or block analytics, or webhook-only
settlements without a customer return/verify request may not be counted. GA4 is not the
accounting ledger. Direct Google-tag purchase warnings are expected: the browser tag
intentionally runs only on public storefront pages, not private invoices.

## Operational diagnostics
While signed in as an administrator, open /api/analytics/purchase (GET). The read-only
response reports whether the measurement secret and production settings are present.
It never shows the secret or sends a purchase. A successful HTTP response from Google
is not proof of report ingestion. Search Vercel logs for [ga4-purchase] fixed reason
labels; verify the real event in GA4 after an authorized consented purchase.


## Test
Run npm test. The purchase endpoint tests use mock orders and mock delivery and do not
send real purchase events to Google. In production, accept analytics on the shop,
view a product and add it to cart; open checkout without submitting payment. Check
GA4 Realtime event counts. Verify purchase delivery only using a real authorized
customer order after the secret has been configured; do not create fake revenue.
