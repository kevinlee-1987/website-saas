-- AlterTable
ALTER TABLE "PortfolioItem" ADD COLUMN     "publishedRevisionVersion" INTEGER,
ADD COLUMN     "revisionVersion" INTEGER NOT NULL DEFAULT 0;
