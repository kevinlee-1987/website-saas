-- CreateEnum
CREATE TYPE "TopupStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "CreditTopupRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "packageId" TEXT,
    "note" TEXT,
    "status" "TopupStatus" NOT NULL DEFAULT 'PENDING',
    "createdBy" TEXT NOT NULL,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CreditTopupRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CreditTopupRequest_tenantId_createdAt_idx" ON "CreditTopupRequest"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "CreditTopupRequest_status_createdAt_idx" ON "CreditTopupRequest"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "CreditTopupRequest" ADD CONSTRAINT "CreditTopupRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
