/*
  Warnings:

  - Added the required column `tenantId` to the `SeoMeta` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "SeoMeta" ADD COLUMN     "tenantId" TEXT NOT NULL;

-- CreateIndex
CREATE INDEX "SeoMeta_tenantId_idx" ON "SeoMeta"("tenantId");

-- AddForeignKey
ALTER TABLE "SeoMeta" ADD CONSTRAINT "SeoMeta_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
