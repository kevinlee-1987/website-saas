-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "blocks" JSONB,
ADD COLUMN     "coverImage" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "blocks" JSONB;
