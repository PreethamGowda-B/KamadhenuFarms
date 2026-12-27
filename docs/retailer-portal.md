# Retail partner portal preview

Routes: /retail-partners (public enquiry), /retailer (private portal), /find-a-store (opt-in store directory), /admin/retailers (admin management). Optional retailer.kamadhenuhoneyfarms.in root rewrite requires domain setup in Vercel/DNS; the path works without the domain.

## Safe rollout
1. Use a separate preview PostgreSQL database with the existing schema. Apply prisma/retailer-portal.sql there with an authorized database operator. Do not run destructive schema resets. Existing consumer checkout, payment routes and price configuration are unchanged.
2. Ensure JWT_SECRET is configured as before. Use separate preview secrets; enter approved wholesale prices under Retail Partners → Wholesale pricing. No price is invented or pre-seeded.
3. Register a real/test shop in Shop CRM, issue its private random access key, deliver it securely to the verified shop owner. A rotated or revoked key invalidates all previous sessions. Do not use real customer records in preview.
4. Sign in to /retailer, submit a request, confirm then dispatch in admin. Mark delivered only after physical delivery; that posts one pending-payment record into existing Shop CRM, updates shop totals, and schedules reorder. Record actual payment in existing shop collection flow, not consumer checkout.
5. Publish store address only after shop owner's consent. Verify directions. Download the store-specific QR from the admin table; the QR leads to the opted-in store directory, not to a tracked affiliate sale.
6. Before production, test concurrent delivery updates, revoked keys, cross-shop isolation, price tampering, mobile layouts, and consumer payment regression against a staging gateway. Apply additive SQL to production only after approval and backup.

No automated payment, commission payouts, invoices, quantity-level inventory deductions, or marketing messages are introduced by this phase. Request totals are wholesale product estimates; admin must confirm any delivery fees and payment terms separately. Public listing is opt-in. The current Sales Executive workflow is retained. Retailer access keys are strong bearer credentials: share privately, rotate if compromised.
