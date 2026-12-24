# KMD AI — WhatsApp customer support pilot

The module is opt-in and **test-number-only**, not yet a production bot. It only accepts signed text messages from explicit allowlisted test senders on the configured Meta phone ID. Never add real customer numbers in this phase. No paid templates, unsolicited messages, customer/order writes, or payment changes. Pricing comes from the existing product catalogue; the assistant reads inventory, answers FAQs, and directs checkout to the existing website.

## Setup (staging / Meta test number)
1. Review the additive Prisma schema change and take a database backup. Use a staging DB first. The project README currently uses `npx prisma db push`; review the diff with Prisma migration tooling before applying, never accept destructive changes. Regenerate Prisma client and run tests/build.
2. In Meta for Developers create or select your business app and WhatsApp test number. Add your own test recipient. Do not deregister or migrate your existing WhatsApp number; assess eligible coexistence separately.
3. Set the following **server-only** environment variables in the staging host (never commit credentials):
   - `KMD_AI_APP_SECRET` (Meta app secret)
   - `KMD_AI_VERIFY_TOKEN` (random webhook verification string)
   - `KMD_AI_PHONE_ID` (test phone number ID)
   - `KMD_AI_ACCESS_TOKEN` (authorized Meta access token)
   - `KMD_AI_GRAPH_VERSION` (supported Graph version selected in current Meta dashboard, e.g. vXX.X)
   - `KMD_AI_TEST_NUMBERS` (comma-separated own test recipients, digits only, including country code)
   - `KMD_AI_GEMINI_KEY` (server-side API key)
   - `KMD_AI_GEMINI_MODEL` (current available text-generation Gemini model ID; verify cost and terms)
   - `KMD_AI_ENABLE=false` (off until explicitly ready)
4. Configure Meta callback on the **storefront** hostname at `/api/whatsapp/webhook`. Supply the verify token and subscribe to the messages field. Test webhook verification and signature handling.
5. Use synthetic text only. The Gemini API receives redacted message text, approved FAQs, catalogue, and up to five previous answered test messages. Redaction is best effort, not guaranteed de-identification. Select a provider plan with suitable data handling and obtain necessary privacy notices before customer rollout.
6. Once test setup is verified, set `KMD_AI_ENABLE=true` on staging, open `/admin/kmd-ai`, review FAQs, select a small monthly request limit, and enable test replies. A limit of zero blocks model calls. No exact currency cap: configure separate provider billing controls.
7. Send a test message. Check inbox status, reply accuracy, duplicate delivery, old timestamps, pause, model limit, failure, language and stock. Test sender only. The send path does not automatically retry ambiguous sends. If an event is stranded in RECEIVED/PROCESSING/SENDING (e.g. platform timeout), inspect manually; a durable worker, reconciliation and retention policy are required before production.
8. Disable in admin and remove env opt-in to stop the pilot. Already in-flight requests may complete. Use manual WhatsApp response if compatible with your number setup.

Before live rollout: verify platform policy and account coexistence, implement robust durable queue and delivery receipt reconciliation, retention/deletion and customer privacy requirements, human handoff and alerting, per-customer abuse limits, verified pricing responses and cost monitoring. The pilot does not create order/payment links or act on customer accounts. Provider bills are not guaranteed zero.

<!-- Preview redeployment requested after webhook verification-token rotation. No application code changes. -->

<!-- Preview redeployment requested after separate webhook and bypass secret rotation. No secrets or application code changes. -->

<!-- Preview rebuild requested after correcting KMD_AI_VERIFY_TOKEN environment scope to Preview. -->

## YCloud coexistence preview

Select `KMD_AI_PROVIDER=ycloud` in **Preview only** (Meta is still the default). Set `KMD_AI_ENABLE=false`, `KMD_AI_YCLOUD_API_KEY` (dedicated YCloud key), `KMD_AI_YCLOUD_WEBHOOK_SECRET` (endpoint signing secret), and `KMD_AI_YCLOUD_PHONE` (the verified E.164 business number with leading +). Keep Gemini model/key and test sender allowlist separate. Do not enable live customer replies. Register `/api/whatsapp/ycloud` on the deployed preview hostname; if protected, use a temporary automation bypass in the URL. Subscribe only to `whatsapp.inbound_message.received` and `whatsapp.message.updated`. Do not subscribe to history, group, contact sync or echo events; decline optional history sharing. Do not expose credentials or use real customer chats for testing. Revoke temporary bypass after testing. The YCloud provider is an intermediary that processes incoming messages; review its privacy terms and consent requirements before connecting a real number. No schema change beyond the original reviewed pilot models; use a separate staging database. Test unsigned/tampered requests, duplicate deliveries, wrong business number, allowlist and API accepted vs sent status. Delivery events arriving before persistence or after timeout require manual reconciliation; production still requires durable job/outbound reconciliation, review, and a stable endpoint. Verify provider pricing, balance/usage and API entitlements before enabling.

<!-- Preview rebuild requested after configuring initial YCloud environment variables. -->

<!-- Preview rebuild requested after configuring the YCloud endpoint signing secret. -->
