-- Additive, repeatable migration. No existing tables/data are changed.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SELECT pg_advisory_xact_lock(70626061);
CREATE TABLE IF NOT EXISTS "ProductReview" (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "orderItemId" TEXT NOT NULL REFERENCES "OrderItem"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "productId" TEXT NOT NULL,
  "size" TEXT NOT NULL,
  "author" TEXT NOT NULL,
  "rating" INTEGER NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
  "comment" TEXT NOT NULL CHECK (char_length("comment") BETWEEN 10 AND 1500),
  "photo" BYTEA,
  "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','PUBLISHED','HIDDEN')),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProductReview_customerId_productId_size_key" ON "ProductReview"("customerId","productId","size");
CREATE INDEX IF NOT EXISTS "ProductReview_productId_size_status_createdAt_idx" ON "ProductReview"("productId","size","status","createdAt");
CREATE INDEX IF NOT EXISTS "ProductReview_status_createdAt_idx" ON "ProductReview"("status","createdAt");
ALTER TABLE "ProductReview" ENABLE ROW LEVEL SECURITY;
COMMIT;
