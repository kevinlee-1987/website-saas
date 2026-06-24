-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "translations" JSONB;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "translations" JSONB;

-- AlterTable
ALTER TABLE "Site" ADD COLUMN     "defaultLocale" TEXT,
ADD COLUMN     "locales" JSONB;
