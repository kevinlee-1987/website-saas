-- CreateEnum
CREATE TYPE "GrowthAlertKind" AS ENUM ('TRAFFIC_DROP', 'KEYWORD_DROP', 'KEYWORD_LOST', 'PAGE_LOST', 'GOAL_AT_RISK');

-- CreateEnum
CREATE TYPE "GrowthAlertSeverity" AS ENUM ('WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "GrowthAlertStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED');

-- CreateTable
CREATE TABLE "GrowthMonitor" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "notifyEmail" TEXT,
    "monthlyClickTarget" INTEGER,
    "lastCheckedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GrowthMonitor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GrowthAlert" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "kind" "GrowthAlertKind" NOT NULL,
    "severity" "GrowthAlertSeverity" NOT NULL,
    "status" "GrowthAlertStatus" NOT NULL DEFAULT 'OPEN',
    "dedupeKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "metrics" JSONB,
    "occurrences" INTEGER NOT NULL DEFAULT 1,
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notifiedAt" TIMESTAMP(3),
    "acknowledgedAt" TIMESTAMP(3),
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "GrowthAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GrowthMonitor_tenantId_key" ON "GrowthMonitor"("tenantId");

-- CreateIndex
CREATE INDEX "GrowthAlert_tenantId_status_severity_idx" ON "GrowthAlert"("tenantId", "status", "severity");

-- CreateIndex
CREATE INDEX "GrowthAlert_tenantId_lastSeenAt_idx" ON "GrowthAlert"("tenantId", "lastSeenAt");

-- CreateIndex
CREATE UNIQUE INDEX "GrowthAlert_tenantId_dedupeKey_key" ON "GrowthAlert"("tenantId", "dedupeKey");

-- AddForeignKey
ALTER TABLE "GrowthMonitor" ADD CONSTRAINT "GrowthMonitor_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GrowthAlert" ADD CONSTRAINT "GrowthAlert_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
