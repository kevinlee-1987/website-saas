-- CreateEnum
CREATE TYPE "GscAccountStatus" AS ENUM ('ACTIVE', 'EXHAUSTED', 'DISABLED');

-- CreateEnum
CREATE TYPE "GscConnectionStatus" AS ENUM ('PENDING', 'VERIFYING', 'ACTIVE', 'FAILED');

-- CreateTable
CREATE TABLE "GscAccount" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "propertyCount" INTEGER NOT NULL DEFAULT 0,
    "maxProperties" INTEGER NOT NULL DEFAULT 950,
    "status" "GscAccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "lastErrorAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GscAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GscConnection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "siteUrl" TEXT NOT NULL,
    "status" "GscConnectionStatus" NOT NULL DEFAULT 'PENDING',
    "verificationToken" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "lastSyncDate" DATE,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GscConnection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GscKeywordDaily" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "connectionId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "query" TEXT NOT NULL,
    "page" TEXT NOT NULL,
    "clicks" INTEGER NOT NULL,
    "impressions" INTEGER NOT NULL,
    "position" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GscKeywordDaily_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GscAccount_email_key" ON "GscAccount"("email");

-- CreateIndex
CREATE INDEX "GscAccount_status_propertyCount_idx" ON "GscAccount"("status", "propertyCount");

-- CreateIndex
CREATE UNIQUE INDEX "GscConnection_tenantId_key" ON "GscConnection"("tenantId");

-- CreateIndex
CREATE INDEX "GscConnection_status_lastSyncedAt_idx" ON "GscConnection"("status", "lastSyncedAt");

-- CreateIndex
CREATE INDEX "GscKeywordDaily_tenantId_date_idx" ON "GscKeywordDaily"("tenantId", "date");

-- CreateIndex
CREATE INDEX "GscKeywordDaily_tenantId_query_date_idx" ON "GscKeywordDaily"("tenantId", "query", "date");

-- CreateIndex
CREATE UNIQUE INDEX "GscKeywordDaily_connectionId_date_query_page_key" ON "GscKeywordDaily"("connectionId", "date", "query", "page");

-- AddForeignKey
ALTER TABLE "GscConnection" ADD CONSTRAINT "GscConnection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GscConnection" ADD CONSTRAINT "GscConnection_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "GscAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GscKeywordDaily" ADD CONSTRAINT "GscKeywordDaily_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GscKeywordDaily" ADD CONSTRAINT "GscKeywordDaily_connectionId_fkey" FOREIGN KEY ("connectionId") REFERENCES "GscConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE;
