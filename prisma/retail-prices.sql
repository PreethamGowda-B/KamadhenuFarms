-- Additive and repeatable; existing products retain their current configured prices.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(70626061);
ALTER TABLE "ProductInventory" ADD COLUMN IF NOT EXISTS "retailPrices" JSONB;
COMMIT;
