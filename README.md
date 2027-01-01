# Kamadhenu Honey Farms

**Direct-to-consumer commerce and retail operations for a real beekeeping business in Bengaluru, India.**

[Visit the live store](https://www.kamadhenuhoneyfarms.in/) · [Explore the farm experience](https://www.kamadhenuhoneyfarms.in/experience) · [Track an order](https://www.kamadhenuhoneyfarms.in/track) · [Retail partnerships](https://www.kamadhenuhoneyfarms.in/retail-partners)

![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-database-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma)
![Deployment](https://img.shields.io/badge/Deployment-Vercel-black?logo=vercel)

## Overview

Kamadhenu Honey Farms connects customers with the farm's honey products while giving the business a unified operational application for online orders, fulfillment, customer records, partner shops, and field sales. Unlike a standalone product landing page, this application maintains persistent transaction records and separates customer checkout, payment-provider settlement, and owner-controlled fulfillment.

The public storefront is deployed on the farm's website. Administrative and partner workflows are access-controlled; their availability depends on approved accounts, database configuration, and the relevant integrations.

## Product and business workflows

| Area | Implemented workflow |
| --- | --- |
| Storefront | Product and weight variants, responsive catalogue/cart, live inventory and retail price reads, referrals and offers, product reviews, store discovery, WhatsApp enquiries. |
| Checkout | Server-calculated price and discount, validated delivery location, shipping quote, Cashfree payment session, explicit retry/recovery for uncertain payment outcomes. |
| Customer | Order lookup, order-scoped access, customer session and saved addresses, order history, eligible invoice access, courier tracking. |
| Owner | Retail price and stock management, customer records, order status, shipment labels/tracking, invoices, payment reconciliation, and audit records. |
| Wholesale | Owner-approved SKU catalogue and minimums, shop onboarding, first and repeat order requests, approval, dispatch, delivery, and collection. Wholesale pricing is independent of consumer pricing. |
| Field sales | Approved-agent email sign-in, assigned-shop workflows, personal referral links, sales and commission review, and collection-based records. Commission approval is not an automated payout. |
| Business operations | Recruitment, application/onboarding-document workflows, moderated product reviews, store directory, push notifications, and reporting. |
| Storefront discovery | Product variant pages and Merchant Center feed, optional consent-controlled analytics, and farm experience features. |

## Architecture

The application uses a single Next.js App Router deployment for the storefront, authenticated dashboards, and server-side route handlers. The public home page integrates `index.html` with client-side storefront logic in `public/script.js`; the administration and partner interfaces use React components. Prisma connects the server to PostgreSQL. Integrations are called by the server where credentials and authoritative decisions are required.

```mermaid
flowchart LR
    C["Customer storefront"] --> API["Next.js route handlers"]
    A["Owner, retailer and sales portals"] --> API
    API --> AUTH["Session and access checks"]
    API --> DOMAIN["Catalogue, checkout and order services"]
    AUTH --> PRISMA["Prisma"]
    DOMAIN --> PRISMA
    PRISMA --> DB[("PostgreSQL")]
    DOMAIN --> CF["Cashfree Payment Gateway"]
    CF --> WEBHOOK["Verified payment webhook"]
    WEBHOOK --> SETTLE["Atomic settlement and order state"]
    SETTLE --> PRISMA
    DOMAIN --> SHIP["Shipping quote service"]
    DOMAIN --> NOTIFY["Email and Firebase notifications"]
    API --> SEC["Distributed security store, when configured"]
```

### Payment lifecycle

```mermaid
sequenceDiagram
    actor Customer
    participant Store as Storefront
    participant API as Checkout API
    participant DB as PostgreSQL
    participant Cashfree as Cashfree

    Customer->>Store: Choose products and delivery details
    Store->>API: Submit cart and checkout request
    API->>DB: Validate current prices and availability; create pending order
    API->>Cashfree: Create payment session
    Cashfree-->>API: Session identifier
    API-->>Store: Payment session and authorized order reference
    Store->>Cashfree: Open hosted checkout
    par Gateway notification
        Cashfree->>API: Signed payment webhook
    and Customer returns
        Store->>API: Verify order or resume payment
        API->>Cashfree: Query gateway order and payment status
    end
    API->>DB: Validate and settle authoritative payment state
    API-->>Store: Confirmed, pending, or safe retry outcome
```

- The client submits product identifiers, variants, and quantities. The server calculates authoritative monetary values from catalogue configuration and live retail prices; it validates availability again during order creation.
- A short-lived, server-signed shipping quote can be reused for the same checkout inputs. Invalid or changed inputs require fresh validation.
- A browser callback is not proof that money has arrived. Cashfree verification and signed webhook processing converge on the server's guarded settlement logic. Unknown outcomes remain pending rather than being labeled failed or charged again.
- The Bengaluru advance-payment workflow collects the configured initial amount through Cashfree. The remaining direct UPI balance can be recorded by an administrator after dispatch, with tracking information, an independently verified transfer, and a reference number. Delivery status and payment status are separate.
- B2B requests do not bypass consumer checkout or create paid records. Delivery creates the wholesale ledger entry; actual collections settle it separately.

Implementation entry points: [checkout handlers](src/app/api/checkout), [Cashfree verification](src/lib/cashfreeVerify.ts), [payment settlement](src/lib/orderPaymentSettlement.ts), [wholesale catalogue](src/lib/wholesale-catalog.ts), and [order state machine](src/lib/orderStateMachine.ts).

## Technology stack

| Layer | Technology |
| --- | --- |
| Web application | Next.js 16 App Router, React 19, TypeScript 5 |
| UI | Tailwind CSS 3, vanilla CSS and JavaScript, Lucide React, Framer Motion |
| Persistence | PostgreSQL, Prisma ORM 5 |
| Gateway | Cashfree PG v3; a Razorpay webhook adapter also exists, but the documented storefront checkout uses Cashfree |
| Authentication and validation | Signed admin sessions, database-backed customer sessions, order access tokens, partner access credentials, Zod validation |
| Integrations | Upstash Redis REST (distributed rate limits / revocation / idempotency when configured), Shiprocket (optional live shipping quotes), SMTP, Firebase Cloud Messaging, Cloudinary |
| Quality | Vitest, TypeScript, ESLint, isolated Chromium browser fixtures |
| Hosting | Vercel |

Versions follow the current lockfile; use `npm ci` to reproduce the installed dependency set.

## Repository structure

```text
KamadhenuFarms/
├── index.html                 # Storefront markup
├── public/                    # Storefront JS/CSS, photos, service worker, static assets
├── src/
│   ├── app/
│   │   ├── admin/             # Owner dashboard, inventory, orders, shops, sales
│   │   ├── api/
│   │   │   ├── checkout/      # Create, retry, return, verify
│   │   │   ├── payment/       # Cashfree webhook
│   │   │   ├── products/      # Public catalogue and inventory
│   │   │   ├── shipping/      # Delivery quotes
│   │   │   ├── customer/      # Customer session, history and notifications
│   │   │   ├── orders/        # Order lookup and invoice access
│   │   │   └── admin/         # Protected operational APIs
│   │   ├── retailer/          # Retail partner order portal
│   │   ├── sales/             # Field sales portal
│   │   └── products/         # Server-rendered variant pages
│   ├── lib/                   # Pricing, shipping, payment, auth and business rules
│   └── middleware.ts          # Route/domain and session protections
├── prisma/                    # Schema, additive SQL and migrations
├── scripts/                   # Controlled production migration hook
├── tests/                     # Automated and browser-fixture tests
├── docs/                      # Rollout and integration guides
├── package.json
└── vercel.json
```

## Local development

### Prerequisites

- Node.js **22.12+ in the Node 22 LTS line**, or Node 24 LTS (compatible with the locked Next.js and Vitest versions).
- npm and Git.
- A dedicated local/development PostgreSQL database or an isolated hosted database.
- A Cashfree sandbox account if exercising real gateway integration. Use fake/mocked gateway responses for routine tests.

```bash
git clone https://github.com/PreethamGowda-B/KamadhenuFarms.git
cd KamadhenuFarms
cp .env.staging.example .env
```

On Windows PowerShell use `Copy-Item .env.staging.example .env`. Configure the new `.env` with **only** local or staging database URLs and credentials; do not copy production secrets or connect a development server to the live database.

```bash
npm ci
npx prisma generate
```

The install script also generates the Prisma client. The explicit command is useful after schema changes.

### Environment configuration

The repository provides [.env.example](.env.example) and [.env.staging.example](.env.staging.example). The latter is the safer starting point for local integration testing. The variables below are configuration **names**, not values.

| Purpose | Environment variables |
| --- | --- |
| Database | `DATABASE_URL`, `DIRECT_URL` |
| App origin | `NEXT_PUBLIC_APP_URL` |
| Session and admin authentication | `JWT_SECRET`, `ORDER_TOKEN_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` |
| Gateway | `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_ENV` |
| Distributed security (recommended when deployed) | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` |
| Optional courier lookup | `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` or `SHIPROCKET_TOKEN` |
| Transactional email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `ADMIN_NOTIFICATION_EMAIL` |
| Media upload | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| Push notifications | Firebase server credentials and public web SDK configuration, as listed in the staging template |
| Optional purchase analytics | `GA4_MEASUREMENT_API_SECRET` (server-side only; see the analytics guide) |

Set `NEXT_PUBLIC_APP_URL` to your development origin, `CASHFREE_ENV=sandbox` explicitly, and provide distinct random signing secrets. The application expects the admin password to be stored as a salted scrypt hash, not plaintext. The staging template shows the expected format. Public-facing Firebase SDK configuration is distinct from service-account credentials; never put privileged keys in a `NEXT_PUBLIC_*` variable.

Set up the optional services only when testing those features. Do not use real recipients, payment accounts, or customer records in development.

### Database initialization

For a **new, empty, disposable local database only**, after checking both connection strings point to that database:

```bash
npx prisma db push
npx prisma db execute --schema prisma/schema.prisma --file prisma/product-reviews.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/premium-experience.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/retail-prices.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/retailer-portal.sql
```

The schema defines the core models, while the additive SQL covers selected feature tables and updates. Existing environments require a migration plan based on their actual baseline: not every historic schema change is represented by a complete Prisma migration history. Never run `db push`, destructive resets, or unreviewed commands against production. Owner-approved wholesale catalogue rows must be configured through the existing admin workflow; there is no invented seed price list.

For a normal local session:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The storefront is the primary entry point. Local admin, retailer and sales paths require appropriately configured test accounts and records.

## Representative HTTP API

These are implemented Next.js route handlers, not a public unauthenticated SDK. See each handler for its input contract, ownership rules, and response format. Mutating calls must be tested on isolated fixtures or staging.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | [/api/products](src/app/api/products/route.ts) | Active catalogue with live retail prices |
| GET | [/api/products/inventory](src/app/api/products/inventory/route.ts) | Current availability and pricing projection |
| POST | [/api/shipping/calculate](src/app/api/shipping/calculate/route.ts) | Calculate delivery and a signed quote |
| POST | [/api/checkout/create-order](src/app/api/checkout/create-order/route.ts) | Validate cart and create payment session |
| POST | [/api/checkout/retry-order](src/app/api/checkout/retry-order/route.ts) | Recheck prior attempt before retry/replacement |
| POST | [/api/checkout/verify](src/app/api/checkout/verify/route.ts) | Authorized server-side payment verification |
| GET | [/api/checkout/return](src/app/api/checkout/return/route.ts) | Gateway-return verification and receipt navigation |
| POST | [/api/payment/cashfree/webhook](src/app/api/payment/cashfree/webhook/route.ts) | Signed gateway event settlement |
| GET | [/api/orders/track](src/app/api/orders/track/route.ts) | Rate-limited order lookup with proof of access |
| GET | [/api/orders/invoice](src/app/api/orders/invoice/route.ts) | Invoice with customer/order ownership checks |
| GET / POST / PATCH | [/api/admin/products](src/app/api/admin/products/route.ts) | Protected catalogue read, stock write and retail-price update |
| POST | [/api/admin/orders/[id]/shipment](src/app/api/admin/orders/%5Bid%5D/shipment/route.ts) | Protected shipment creation |
| GET / POST | [/api/retailer](src/app/api/retailer/route.ts) | Private retailer session and order requests |
| POST | [/api/shops/[id]/orders](src/app/api/shops/%5Bid%5D/orders/route.ts) | Authorized wholesale order request |
| GET / POST | [/api/sales/partner](src/app/api/sales/partner/route.ts) | Assigned-agent sales partner operations |

## Security and data integrity

- Admin session signatures, expiry and role checks protect administration; customer sessions are DB-backed and invoice/verification access is scoped to the customer or signed order reference. Public order lookup returns limited information after access proof.
- Cashfree webhook authenticity and timestamp are checked. Settlement validates the expected gateway order, amount and currency; the order/payment state machine and transactions guard duplicate or invalid transitions.
- Product price changes use an explicit admin action, compare the expected prior catalogue and audit successful changes. The checkout checks current prices rather than accepting a client-provided total.
- Retail partner keys can be rotated or revoked; field sales access and shop/order scope are checked. Wholesale prices and collection records are server-controlled.
- Distributed security is used when Upstash is configured. Without shared storage, local fallbacks do not provide the same cross-instance rate limiting, revocation, or idempotency guarantees.
- HTTP security headers and explicit allowed origins are configured. The current CSP accommodates inline storefront code and external gateway SDKs; it should be hardened and regression-tested over time.

These are implementation controls, not a blanket security certification. Never expose secrets, customer data, production logs, or account-specific operational information in public issues, screenshots, or commits.

## Testing and validation

```bash
npm test
npx vitest run --config vitest.retail.config.mts
npx vitest run --config vitest.review.config.mts
npm run lint
npx tsc --noEmit
npx next build
```

The main Vitest suite uses `tests/**/*.test.ts`; the retailer and review configurations include targeted tests. Test coverage includes Cashfree return/cancel/retry, webhook settlement, pricing and stock, shipping quote integrity, role/ownership guards, invoice generation, referrals, analytics consent, and wholesale workflows.

For the isolated desktop/mobile checkout fixture, configure a local Chromium executable with `CHROME_PATH` and run:

```bash
node tests/mobile-checkout-browser.mjs
```

The fixture serves actual storefront markup and scripts with mocked gateway and API responses; it creates no real orders or payments. The [sales portal guide](docs/sales-portal.md) describes a separate browser fixture for the compiled app.

Treat these commands as the reproducible test entry points, not as a claim that every test passed on the current commit. Validate real provider behavior separately in a permitted sandbox.

## Deployment

The production storefront is hosted on Vercel. Preview and local environments must use distinct databases, gateway sandbox credentials, and non-production notification settings.

`npm run build` runs the repository's [migration hook](scripts/migrate-product-reviews.cjs), Prisma client generation, and the Next.js build. The hook executes a limited additive SQL set **when `VERCEL_ENV=production`**; it does not replace the controlled deployment process for other migrations. Use `npx next build` for an isolated build check without invoking that hook. Review schema changes and backups before production rollout; keep production configuration and provider callback setup in protected project settings.

| Guide | Scope |
| --- | --- |
| [Retail partner portal](docs/retailer-portal.md) | Staged schema rollout, access, requests and delivery |
| [Sales portal](docs/sales-portal.md) | Account enablement, attribution, reporting, staging verification |
| [Merchant Center feed](docs/google-merchant-feed.md) | Reviewable product offers and variant landing pages |
| [GA4 commerce analytics](docs/google-analytics-ecommerce.md) | Consent and verified purchase reporting |
| [Premium storefront](docs/premium-storefront-preview.md) | Feature configuration and staging acceptance criteria |

## Scope and limitations

- The business application is live, but provider configuration, delivery coverage, payment reconciliation, notification delivery, and isolated end-to-end test results require environment-specific verification.
- Stock is a configured availability status rather than a complete warehouse-level quantity allocation system. Retail and wholesale price changes are distinct, and any historical pricing and printed material must be reconciled by the owner.
- Optional assisted shopping, batch traceability, delivery plans, and analytics features depend on applicable schema/configuration and consent. Delivery requests are not recurring automatic charges or automatic dispatches.
- External shopping feeds, shipping providers, payment gateways and analytics can update asynchronously. Merchant feed health does not imply every variant is approved or every conversion attributed.
- No automated commission disbursement is represented. Staging tests do not prove real-device payment return behavior or production settlement.
- Next steps: consolidate the full database initialization history; automate reproducible CI lint/type/test checks, including targeted test configurations; strengthen CSP and review administrative authorization consistently; expand sandbox mobile/payment regression coverage.

## Author

**Preetham Gowda B** — founder and developer, Kamadhenu Honey Farms.

[GitHub](https://github.com/PreethamGowda-B) · [Kamadhenu Honey Farms](https://www.kamadhenuhoneyfarms.in/)

