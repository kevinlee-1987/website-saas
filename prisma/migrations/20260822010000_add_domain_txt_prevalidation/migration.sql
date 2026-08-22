-- AlterEnum
ALTER TYPE "DomainStatus" ADD VALUE 'READY';

-- AlterTable
ALTER TABLE "Domain" ADD COLUMN     "sslStatus" TEXT,
ADD COLUMN     "verificationRecords" JSONB;
