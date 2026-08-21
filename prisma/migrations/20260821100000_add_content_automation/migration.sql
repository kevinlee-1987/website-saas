-- CreateEnum
CREATE TYPE "ContentAutomationMode" AS ENUM ('APPROVAL', 'UNATTENDED');

-- CreateEnum
CREATE TYPE "TopicStatus" AS ENUM ('PENDING', 'REJECTED', 'GENERATING', 'NEEDS_REVIEW', 'APPROVED', 'PUBLISHED', 'FAILED');

-- CreateTable
CREATE TABLE "ContentAutomation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "mode" "ContentAutomationMode" NOT NULL DEFAULT 'APPROVAL',
    "postsPerWeek" INTEGER NOT NULL DEFAULT 1,
    "lang" TEXT NOT NULL DEFAULT 'en',
    "categoryId" TEXT,
    "author" TEXT,
    "minImpressions" INTEGER NOT NULL DEFAULT 50,
    "minFactCoverage" INTEGER NOT NULL DEFAULT 90,
    "lastPlannedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContentAutomation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TopicCandidate" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "status" "TopicStatus" NOT NULL DEFAULT 'PENDING',
    "sourceQuery" TEXT NOT NULL,
    "sourceImpressions" INTEGER NOT NULL DEFAULT 0,
    "sourcePosition" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "title" TEXT NOT NULL,
    "angle" TEXT NOT NULL DEFAULT '',
    "score" INTEGER NOT NULL DEFAULT 0,
    "postId" TEXT,
    "factCoverage" INTEGER,
    "unverified" JSONB,
    "annotatedBody" TEXT,
    "factsUsed" JSONB,
    "lastError" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TopicCandidate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContentAutomation_tenantId_key" ON "ContentAutomation"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "TopicCandidate_postId_key" ON "TopicCandidate"("postId");

-- CreateIndex
CREATE INDEX "TopicCandidate_tenantId_status_idx" ON "TopicCandidate"("tenantId", "status");

-- CreateIndex
CREATE INDEX "TopicCandidate_tenantId_createdAt_idx" ON "TopicCandidate"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TopicCandidate_tenantId_sourceQuery_key" ON "TopicCandidate"("tenantId", "sourceQuery");

-- AddForeignKey
ALTER TABLE "ContentAutomation" ADD CONSTRAINT "ContentAutomation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopicCandidate" ADD CONSTRAINT "TopicCandidate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TopicCandidate" ADD CONSTRAINT "TopicCandidate_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;
