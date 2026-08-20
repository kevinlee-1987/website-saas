CREATE TYPE "JobStatus" AS ENUM ('PENDING','RUNNING','SUCCEEDED','FAILED');
CREATE TABLE "BackgroundJob" ("id" TEXT NOT NULL,"tenantId" TEXT,"resellerId" TEXT,"type" TEXT NOT NULL,"payload" JSONB NOT NULL,"status" "JobStatus" NOT NULL DEFAULT 'PENDING',"idempotencyKey" TEXT,"attempts" INTEGER NOT NULL DEFAULT 0,"maxAttempts" INTEGER NOT NULL DEFAULT 5,"runAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"lockedAt" TIMESTAMP(3),"lockedBy" TEXT,"lastError" TEXT,"completedAt" TIMESTAMP(3),"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL,CONSTRAINT "BackgroundJob_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "BackgroundJob_idempotencyKey_key" ON "BackgroundJob"("idempotencyKey");
CREATE INDEX "BackgroundJob_status_runAt_idx" ON "BackgroundJob"("status","runAt");
CREATE INDEX "BackgroundJob_tenantId_createdAt_idx" ON "BackgroundJob"("tenantId","createdAt");
