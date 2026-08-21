-- CreateEnum
CREATE TYPE "AeoEngine" AS ENUM ('PERPLEXITY', 'OPENAI', 'CLAUDE');

-- CreateEnum
CREATE TYPE "AeoOutcome" AS ENUM ('CITED', 'MENTIONED', 'ABSENT', 'ERROR');

-- CreateTable
CREATE TABLE "AeoQuestion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "sourceQuery" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AeoQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AeoObservation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "engine" "AeoEngine" NOT NULL,
    "outcome" "AeoOutcome" NOT NULL,
    "citedUrl" TEXT,
    "competitors" JSONB,
    "snippet" TEXT,
    "errorMessage" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AeoObservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AeoConfig" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "engines" JSONB,
    "brandTerms" JSONB,
    "lastRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AeoConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AeoQuestion_tenantId_enabled_idx" ON "AeoQuestion"("tenantId", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "AeoQuestion_tenantId_text_key" ON "AeoQuestion"("tenantId", "text");

-- CreateIndex
CREATE INDEX "AeoObservation_tenantId_engine_checkedAt_idx" ON "AeoObservation"("tenantId", "engine", "checkedAt");

-- CreateIndex
CREATE INDEX "AeoObservation_tenantId_checkedAt_idx" ON "AeoObservation"("tenantId", "checkedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AeoObservation_questionId_engine_checkedAt_key" ON "AeoObservation"("questionId", "engine", "checkedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AeoConfig_tenantId_key" ON "AeoConfig"("tenantId");

-- AddForeignKey
ALTER TABLE "AeoQuestion" ADD CONSTRAINT "AeoQuestion_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AeoObservation" ADD CONSTRAINT "AeoObservation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AeoObservation" ADD CONSTRAINT "AeoObservation_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "AeoQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AeoConfig" ADD CONSTRAINT "AeoConfig_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
