-- CreateEnum
CREATE TYPE "PageRenderMode" AS ENUM ('blocks', 'custom');

-- AlterTable
ALTER TABLE "Page" ADD COLUMN     "customCss" TEXT,
ADD COLUMN     "customHtml" TEXT,
ADD COLUMN     "renderMode" "PageRenderMode" NOT NULL DEFAULT 'blocks';
