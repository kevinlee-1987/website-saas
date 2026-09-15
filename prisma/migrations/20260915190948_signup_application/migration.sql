-- CreateEnum
CREATE TYPE "SignupApplicationStatus" AS ENUM ('PENDING', 'CONTACTED', 'ACTIVATED', 'REJECTED');

-- CreateTable
CREATE TABLE "SignupApplication" (
    "id" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "industry" TEXT NOT NULL,
    "businessDesc" TEXT,
    "contactName" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "wechat" TEXT,
    "planIntent" TEXT,
    "status" "SignupApplicationStatus" NOT NULL DEFAULT 'PENDING',
    "note" TEXT,
    "tenantId" TEXT,
    "resellerId" TEXT,
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SignupApplication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SignupApplication_status_createdAt_idx" ON "SignupApplication"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SignupApplication_email_idx" ON "SignupApplication"("email");

-- AddForeignKey
ALTER TABLE "SignupApplication" ADD CONSTRAINT "SignupApplication_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SignupApplication" ADD CONSTRAINT "SignupApplication_resellerId_fkey" FOREIGN KEY ("resellerId") REFERENCES "Reseller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
