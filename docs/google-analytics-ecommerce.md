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
site origin allow these. The purchase endpoint is disabled in preview, sandbox and when
the secret is missing. It uses the existing consented GA client/session IDs, independently
checks the order owner, recent verified fully paid Cashfree order and authoritative items
and totals. It transmits only public SKUs, quantities, net merchandise value, shipping
and a stable hashed transaction ID. The tag is not loaded on the private confirmation page.

Partially paid COD, refunded/cancelled, old and unsupported orders are excluded. A customer
must visit a confirmation page with a recent consented analytics context; offline/admin
settlements, later COD balances and customers who block analytics or leave before
confirmation may not be counted. GA4 transaction IDs, browser markers and the existing
distributed idempotency helper reduce duplicates. GA4 is not the accounting ledger.

## Test
Run npm test. The purchase endpoint tests use mock orders and mock delivery and do not
send real purchase events to Google. In production, accept analytics on the shop,
view a product and add it to cart; open checkout without submitting payment. Check
GA4 Realtime event counts. Verify purchase delivery only using a real authorized
customer order after the secret has been configured; do not create fake revenue.
