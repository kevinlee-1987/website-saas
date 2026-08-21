-- CreateTable
CREATE TABLE "GrowthAutopilot" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "gscConnectedAt" TIMESTAMP(3),
    "contentEnabledAt" TIMESTAMP(3),
    "unattendedAt" TIMESTAMP(3),
    "lastCheckedAt" TIMESTAMP(3),
    "lastNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GrowthAutopilot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GrowthAutopilot_tenantId_key" ON "GrowthAutopilot"("tenantId");

-- AddForeignKey
ALTER TABLE "GrowthAutopilot" ADD CONSTRAINT "GrowthAutopilot_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
