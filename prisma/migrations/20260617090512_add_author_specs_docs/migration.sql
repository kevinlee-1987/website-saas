-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "author" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "documents" JSONB,
ADD COLUMN     "specs" JSONB;
