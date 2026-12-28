-- CreateTable
CREATE TABLE "SalesPortal" (
    "agentId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "dailyKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "monthlyKg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "challenge" TEXT,
    "expires" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalesPortal_pkey" PRIMARY KEY ("agentId")
);

-- CreateTable
CREATE TABLE "AgentRate" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "fieldPaise" INTEGER NOT NULL,
    "onlinePaise" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedBy" TEXT NOT NULL,

    CONSTRAINT "AgentRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentSale" (
    "orderId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,

    CONSTRAINT "AgentSale_pkey" PRIMARY KEY ("orderId")
);

-- CreateTable
CREATE TABLE "AgentPayout" (
    "saleKey" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedBy" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3),
    "paidBy" TEXT,
    "reference" TEXT,

    CONSTRAINT "AgentPayout_pkey" PRIMARY KEY ("saleKey")
);

-- CreateIndex
CREATE UNIQUE INDEX "SalesPortal_code_key" ON "SalesPortal"("code");

-- CreateIndex
CREATE INDEX "AgentRate_agentId_startsAt_idx" ON "AgentRate"("agentId", "startsAt");

-- CreateIndex
CREATE INDEX "AgentSale_agentId_idx" ON "AgentSale"("agentId");

-- CreateIndex
CREATE INDEX "AgentPayout_agentId_idx" ON "AgentPayout"("agentId");

-- AddForeignKey
ALTER TABLE "SalesPortal" ADD CONSTRAINT "SalesPortal_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentRate" ADD CONSTRAINT "AgentRate_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "SalesPortal"("agentId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentSale" ADD CONSTRAINT "AgentSale_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentSale" ADD CONSTRAINT "AgentSale_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "SalesPortal"("agentId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentPayout" ADD CONSTRAINT "AgentPayout_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "SalesPortal"("agentId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Only the trusted application server accesses these tables. No client policies.
ALTER TABLE "SalesPortal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AgentRate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AgentSale" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "AgentPayout" ENABLE ROW LEVEL SECURITY;
