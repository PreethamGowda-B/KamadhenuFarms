# Kamadhenu sales portal

## Rollout

1. Apply only [the sales portal migration](../prisma/migrations/20261228000000_sales_portal/migration.sql) once to the target PostgreSQL database before deploying the app. It creates four new tables and their indexes and references. Existing agent sessions will need a new sign-in. The ordinary build does not run this SQL. Do not reset the database.
2. Confirm the environment has the shared application JWT secret, SMTP credentials and the existing wholesale catalog setup. Email codes are sent only to the address on the approved application. Verify email delivery in a staging account before handing out access.
3. Deploy the application. Use the main site at `/sales` or point the optional sales subdomain at the same deployment. The separate subdomain requires Vercel domain setup and DNS. The owner manages accounts at `/admin/sales-team`.
4. In Recruitment, select or hire the correct applicant. Verify their email, territory and authorization dates. In Sales Team choose the agent, enter agreed rates and targets, check Enable sales access and save. Zero leaves that rate or goal off. Copy the private sign-in link in Sales Agents and send it to the verified agent. The public ID verification page (`/verify/<sales ID>`) is for customers and shops, not for logging in. A selected agent becomes publicly authorized only after access is enabled; existing hired representatives retain their separate field authorization until revoked or expired. Onboarding documents require a matching signed-in agent or administrator session and an approved or sent document. Never forward a sign-in code.
5. Verify access with a test agent before rollout. Check order requests in Retail Partners, and check an online order using the test agent’s personal link in the same browser. Test orders and payments only in a non-production environment. To suspend access uncheck Enable sales access and save.

## How sales are recorded

- Field agents register shops or request orders for existing assigned shops. Orders use owner-approved wholesale prices. The owner confirms and dispatches them in Retail Partners. Delivery creates the field ledger entry, and collection records settle the balance.
- Personal links and QR codes open the storefront. The last link in the same browser is credited for seven days. Attribution is checked again at checkout. A matching agent email or phone is excluded. Referral attribution does not alter coupon amounts.
- Commission uses net honey weight and the rate effective when the order enters the ledger. The field date is delivery and the online date is order creation. Targets use India time. A partial advance or undelivered order earns no commission.
- In Sales Team review individual qualifying sales. Approval does not send money. After an external payment, record its reference. Review previously paid returns manually. Download CSV reports by month and channel.

## Validation

Run `npm test` and `npx next build`. Then set `CHROME_PATH` to a Chromium browser and run `node tests/sales-browser.mjs`. The browser test serves compiled pages locally using sample account, order and reporting data. It does not send email or connect to real accounts.

