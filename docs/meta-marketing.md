# Meta website marketing
Dataset/pixel 1543505327593335. Existing KMD AI dataset and Google Analytics are untouched.
Separate advertising opt-in is disabled by default; no noscript tracker or automatic advanced matching.
The browser tag is limited to the production public store and six public variant pages.
Unexpected query parameters and nonpublic referrers prevent activation (fbclid and strictly validated public product/size selections are allowed).
Disable automatic advanced matching and automatic events without code in Events Manager before the production test.
Do not enable automatic events/form collection on the store.

The browser sends PageView, ViewContent, AddToCart and InitiateCheckout. No Purchase fires
from the browser; the separate server endpoint verifies customer ownership, consent, a recent
fully paid INR Cashfree order and matching paid payment, then claims a stable idempotency key.
Only Meta cookies and user agent are sent for matching, plus public item IDs/quantities,
verified order total and a hashed event ID. Missing Meta cookies, COD, preview, sandbox,
revoked consent, older payments and unsupported SKUs are excluded. Server reports depend on a
consented customer reaching confirmation; it is not accounting or guaranteed complete attribution.

To activate server delivery: In Events Manager > dataset Settings > Conversions API, generate an
access token for this dataset and put it in Vercel's Production-only server variable
META_CAPI_ACCESS_TOKEN (never NEXT_PUBLIC_, never commit or paste into chat).
Redeploy and verify one real authorized completed payment. No fake production revenue.
Browser testing: in Events Manager Test events, open the canonical homepage, decline both options
and check no Pixel activity; reopen Privacy preferences and allow advertising only, then navigate
to a product, add to cart, and start checkout. Confirm events and correct IDs/INR values; withdraw
consent and check no further events. GA consent remains separate. Verify Meta ad account assigned
and catalogue IDs match before launching paid campaigns. Check attribution with a real ad click
before paid scaling; URLs with parameters other than fbclid and validated product/size selections deliberately do not activate Meta.
