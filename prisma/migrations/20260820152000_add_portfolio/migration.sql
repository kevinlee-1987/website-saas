-- CreateTable
CREATE TABLE "PortfolioItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "summary" TEXT,
    "client" TEXT,
    "industry" TEXT,
    "location" TEXT,
    "year" INTEGER,
    "scale" TEXT,
    "coverImage" TEXT,
    "images" JSONB,
    "content" TEXT NOT NULL DEFAULT '',
    "status" "PublishStatus" NOT NULL DEFAULT 'DRAFT',
    "seoMetaId" TEXT,
    "translations" JSONB,
    "publishedAt" TIMESTAMP(3),
    "publishedSlug" TEXT,
    "publishedSnapshot" JSONB,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortfolioItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioItem_seoMetaId_key" ON "PortfolioItem"("seoMetaId");

-- CreateIndex
CREATE INDEX "PortfolioItem_tenantId_status_idx" ON "PortfolioItem"("tenantId", "status");

-- CreateIndex
CREATE INDEX "PortfolioItem_tenantId_deletedAt_idx" ON "PortfolioItem"("tenantId", "deletedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioItem_tenantId_slug_key" ON "PortfolioItem"("tenantId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "PortfolioItem_tenantId_publishedSlug_key" ON "PortfolioItem"("tenantId", "publishedSlug");

-- AddForeignKey
ALTER TABLE "PortfolioItem" ADD CONSTRAINT "PortfolioItem_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortfolioItem" ADD CONSTRAINT "PortfolioItem_seoMetaId_fkey" FOREIGN KEY ("seoMetaId") REFERENCES "SeoMeta"("id") ON DELETE SET NULL ON UPDATE CASCADE;
