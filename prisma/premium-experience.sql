-- Additive only. Apply to a dedicated staging database for write testing.
CREATE TABLE IF NOT EXISTS "HoneyBatch" (
  "code" TEXT PRIMARY KEY,
  "productId" TEXT NOT NULL,
  "origin" TEXT NOT NULL,
  "harvestedOn" DATE NOT NULL,
  "packedOn" DATE NOT NULL CHECK ("packedOn" >= "harvestedOn"),
  "published" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS "HoneyDeliveryPlan" (
  "id" TEXT PRIMARY KEY,
  "customerId" TEXT NOT NULL REFERENCES "Customer"("id") ON DELETE CASCADE,
  "offerId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL CHECK ("quantity" BETWEEN 1 AND 12),
  "intervalDays" INTEGER NOT NULL CHECK ("intervalDays" IN (30, 60, 90)),
  "nextDate" DATE NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'REQUESTED' CHECK ("status" IN ('REQUESTED','ACTIVE','CANCELLED')),
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS "HoneyDeliveryPlan_one_open_offer" ON "HoneyDeliveryPlan"("customerId", "offerId") WHERE "status" IN ('REQUESTED', 'ACTIVE');
ALTER TABLE "HoneyBatch" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "HoneyDeliveryPlan" ENABLE ROW LEVEL SECURITY;

-- Optional website AI has a hard atomic daily reservation cap. No text is stored.
CREATE TABLE IF NOT EXISTS "KmdWebAiDaily" (
  "day" DATE PRIMARY KEY,
  "attempted" INTEGER NOT NULL DEFAULT 0 CHECK ("attempted" >= 0)
);
ALTER TABLE "KmdWebAiDaily" ENABLE ROW LEVEL SECURITY;
