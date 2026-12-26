# Premium storefront · preview phases 1–8
Branch: `preview/premium-storefront-phase-1`. Do not merge to main without owner approval.

## Review entry points
- Homepage: responsive experience strip, footer links, order drawer link.
- `/experience`: farm discovery, catalog-grounded guided shopping, gift basket, Honey Club, delivery requests, batch lookup.
- Product details: existing actual images, photo selection/magnification, real variants and pricing, original checkout; no price or payment changes.
- `/admin/honey-experience`: admin-only batch management, published QR label downloads, delivery requests.
- Existing payment, order verification, pricing, reviews, referral validation, shipping calculation and Meta catalog code remain authoritative. No real payment should be made during preview QA.

## Database / staging
Production Vercel builds apply only additive SQL using the existing review migration hook. Preview builds do not modify production databases; new premium writes are blocked by default in preview. To end-to-end test admin publishing and delivery requests, configure a **separate staging database**, apply `prisma/premium-experience.sql` with `prisma db execute --schema prisma/schema.prisma --file prisma/premium-experience.sql`, then set `PREMIUM_PREVIEW_WRITES=true` for that isolated preview. Never set it for a shared production database. New tables use parameterized queries, authenticated customer scoping and RLS. No fake batch records are seeded. Print real QR codes only after verifying the production trace URL.
 
## Feature limitations
- The shopping assistant answers from the deterministic catalog and policy links. Optional Gemini intent classification is off by default, available only in production for signed-in customers who opt in, using existing KMD AI provider settings and a hard atomic daily cap (default 20, maximum 100). To enable, apply the additive migration, configure KMD_AI_GEMINI_KEY and KMD_AI_GEMINI_MODEL, and set KMD_WEB_AI_ENABLE=true. No AI text is exposed directly, and no external model call is made on preview. The WhatsApp AI pilot and immersive 3D feature branch remain separate and have not been merged.
- Delivery plans record a request, interval and target delivery date. Owner confirmation and manual payment are required per delivery; there is no recurring billing, auto-dispatch, or scheduled reminder job.
- Honey Club progress is a nonredeemable membership indicator, not cash credit. Real active referral/reward codes from existing records are shown.
- Gifting adds selected actual jars to the native basket; custom notes, packaging and cost are negotiated separately with the farm. No new gift SKUs or fabricated bundles.
- Consent UI is exercisable on preview with session-only choices and no GA/Meta tracking. Preview pages are not intended for indexing.
 
## Acceptance tests
1. Test mobile 320/390/430px, tablet 768px, desktop 1440px. Check the reel, scroll-to-top, WhatsApp, cart CTA, footer and consent controls do not overlap.
2. Navigate every experience tab with touch and keyboard. Verify product image thumbnails and magnification. Verify current product availability and prices.
3. Build gift basket, confirm native drawer shows selected variants and quantities exactly once; reload or open a shared URL and verify no accidental adds. Test unavailable stock and blocked storage. Confirm no payment is initiated.
4. Sign in to one staging customer, inspect orders/club progress and issued referral codes. Confirm another account cannot read the first account's data or cancel its plans.
5. With isolated staging DB: create unpublished batch, verify not publicly visible, publish, confirm public lookup/QR, unpublish and confirm unavailable. Use real verified batch details only for production.
6. Request a delivery plan, reject duplicates, confirm as admin, cancel as the same customer; verify no order/payment is created. Check query/POST authorization, invalid dates, invalid variants, and cross-origin requests.
7. Verify preview noindex and consent (allow all, decline all, custom preferences); confirm no external GA/Meta tracking from preview and no server payment calls.
8. Confirm main and the existing virtual farm branch stay unchanged; separately reconcile the older immersive 3D branch with current checkout and test device performance before integrating it.
