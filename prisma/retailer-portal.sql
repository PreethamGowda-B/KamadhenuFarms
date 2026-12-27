-- Additive only: run on a separate preview database first.
BEGIN;
CREATE TABLE IF NOT EXISTS "RetailerAccess" (
  "shopId" TEXT PRIMARY KEY REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "secretHash" TEXT UNIQUE,
  "enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "publicListing" BOOLEAN NOT NULL DEFAULT FALSE,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS "WholesalePrice" (
  "sku" TEXT PRIMARY KEY,
  "pricePaise" INTEGER NOT NULL CHECK ("pricePaise" > 0),
  "minimumQty" INTEGER NOT NULL DEFAULT 1 CHECK ("minimumQty" BETWEEN 1 AND 1000),
  "enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS "RetailerRequest" (
  "id" TEXT PRIMARY KEY,
  "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "items" JSONB NOT NULL,
  "totalPaise" INTEGER NOT NULL CHECK ("totalPaise" > 0),
  "notes" TEXT,
  "status" TEXT NOT NULL DEFAULT 'REQUESTED' CHECK ("status" IN ('REQUESTED','CONFIRMED','DISPATCHED','DELIVERED','CANCELLED')),
  "ledgerOrderId" TEXT UNIQUE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "RetailerRequest_shopId_createdAt_idx" ON "RetailerRequest"("shopId","createdAt");
CREATE INDEX IF NOT EXISTS "RetailerRequest_status_createdAt_idx" ON "RetailerRequest"("status","createdAt");
COMMIT;
