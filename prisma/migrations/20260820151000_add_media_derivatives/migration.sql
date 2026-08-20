-- CreateEnum
CREATE TYPE "DerivativeKind" AS ENUM ('THUMB', 'MEDIUM', 'LARGE');

-- CreateEnum
CREATE TYPE "DerivativeStatus" AS ENUM ('SKIPPED', 'PENDING', 'READY', 'FAILED');

-- AlterTable
ALTER TABLE "MediaAsset" ADD COLUMN     "derivativeStatus" "DerivativeStatus" NOT NULL DEFAULT 'SKIPPED',
ADD COLUMN     "storageKey" TEXT;

-- CreateTable
CREATE TABLE "MediaDerivative" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "mediaAssetId" TEXT NOT NULL,
    "kind" "DerivativeKind" NOT NULL,
    "url" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MediaDerivative_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MediaDerivative_tenantId_idx" ON "MediaDerivative"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "MediaDerivative_mediaAssetId_kind_key" ON "MediaDerivative"("mediaAssetId", "kind");

-- AddForeignKey
ALTER TABLE "MediaDerivative" ADD CONSTRAINT "MediaDerivative_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MediaDerivative" ADD CONSTRAINT "MediaDerivative_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "MediaAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;
