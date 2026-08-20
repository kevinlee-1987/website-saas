-- Account / Workspace / Reseller commercial ownership boundary.
CREATE TYPE "ResellerStatus" AS ENUM ('ACTIVE', 'SUSPENDED');
CREATE TYPE "ResellerRole" AS ENUM ('OWNER', 'ADMIN', 'VIEWER');

CREATE TABLE "Reseller" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "status" "ResellerStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Reseller_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ResellerMembership" (
    "id" TEXT NOT NULL,
    "resellerId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ResellerRole" NOT NULL DEFAULT 'VIEWER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ResellerMembership_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Tenant" ADD COLUMN "resellerId" TEXT;

CREATE UNIQUE INDEX "Reseller_slug_key" ON "Reseller"("slug");
CREATE INDEX "Reseller_status_idx" ON "Reseller"("status");
CREATE UNIQUE INDEX "ResellerMembership_resellerId_userId_key" ON "ResellerMembership"("resellerId", "userId");
CREATE INDEX "ResellerMembership_resellerId_idx" ON "ResellerMembership"("resellerId");
CREATE INDEX "ResellerMembership_userId_idx" ON "ResellerMembership"("userId");
CREATE INDEX "Tenant_resellerId_idx" ON "Tenant"("resellerId");

ALTER TABLE "ResellerMembership"
  ADD CONSTRAINT "ResellerMembership_resellerId_fkey"
  FOREIGN KEY ("resellerId") REFERENCES "Reseller"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ResellerMembership"
  ADD CONSTRAINT "ResellerMembership_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Tenant"
  ADD CONSTRAINT "Tenant_resellerId_fkey"
  FOREIGN KEY ("resellerId") REFERENCES "Reseller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
