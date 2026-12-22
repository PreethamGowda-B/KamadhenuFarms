-- CreateTable
CREATE TABLE "OrderLabelToken" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "activeOrderId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "tokenNonce" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedBy" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderLabelToken_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "OrderLabelToken_activeOrderId_key" ON "OrderLabelToken"("activeOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderLabelToken_tokenHash_key" ON "OrderLabelToken"("tokenHash");

-- CreateIndex
CREATE INDEX "OrderLabelToken_orderId_isActive_idx" ON "OrderLabelToken"("orderId", "isActive");

-- AddForeignKey
ALTER TABLE "OrderLabelToken" ADD CONSTRAINT "OrderLabelToken_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
