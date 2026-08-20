ALTER TABLE "Page"
  ADD COLUMN "revisionVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "publishedRevisionVersion" INTEGER,
  ADD COLUMN "publishedSlug" TEXT,
  ADD COLUMN "publishedSnapshot" JSONB;

ALTER TABLE "Product"
  ADD COLUMN "revisionVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "publishedRevisionVersion" INTEGER,
  ADD COLUMN "publishedSlug" TEXT,
  ADD COLUMN "publishedSnapshot" JSONB;

ALTER TABLE "Post"
  ADD COLUMN "revisionVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "publishedRevisionVersion" INTEGER,
  ADD COLUMN "publishedSlug" TEXT,
  ADD COLUMN "publishedSnapshot" JSONB;

CREATE TABLE "ContentRevision" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "action" TEXT NOT NULL,
  "actorId" TEXT,
  "restoredFromVersion" INTEGER,
  "snapshot" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContentRevision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContentRevision_entityType_entityId_version_key"
  ON "ContentRevision"("entityType", "entityId", "version");
CREATE INDEX "ContentRevision_tenantId_entityType_entityId_createdAt_idx"
  ON "ContentRevision"("tenantId", "entityType", "entityId", "createdAt");
CREATE UNIQUE INDEX "Page_tenantId_publishedSlug_key" ON "Page"("tenantId", "publishedSlug");
CREATE UNIQUE INDEX "Product_tenantId_publishedSlug_key" ON "Product"("tenantId", "publishedSlug");
CREATE UNIQUE INDEX "Post_tenantId_publishedSlug_key" ON "Post"("tenantId", "publishedSlug");

ALTER TABLE "ContentRevision" ADD CONSTRAINT "ContentRevision_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Freeze the public representation of already-published records during rollout.
UPDATE "Page" SET
  "publishedSlug" = "slug",
  "publishedSnapshot" = jsonb_strip_nulls(jsonb_build_object(
    'title', "title", 'slug', "slug", 'content', "content", 'blocks', "blocks",
    'renderMode', "renderMode"::text, 'customHtml', "customHtml", 'customCss', "customCss",
    'customTemplateId', "customTemplateId", 'translations', "translations"
  ))
WHERE "status" = 'PUBLISHED';

UPDATE "Product" p SET
  "publishedSlug" = p."slug",
  "publishedSnapshot" = jsonb_strip_nulls(jsonb_build_object(
    'title', p."title", 'slug', p."slug", 'description', p."description", 'type', p."type"::text,
    'categoryId', p."categoryId", 'brandId', p."brandId", 'moq', p."moq", 'leadTime', p."leadTime",
    'images', p."images", 'blocks', p."blocks", 'specs', p."specs", 'documents', p."documents",
    'translations', p."translations", 'variants', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', v."id", 'sku', v."sku", 'attrs', v."attrs",
        'basePrice', v."basePrice"::text, 'image', v."image") ORDER BY v."id")
      FROM "ProductVariant" v WHERE v."productId" = p."id"
    ), '[]'::jsonb)
  ))
WHERE p."status" = 'PUBLISHED';

UPDATE "Post" SET
  "publishedSlug" = "slug",
  "publishedSnapshot" = jsonb_strip_nulls(jsonb_build_object(
    'title', "title", 'slug', "slug", 'excerpt', "excerpt", 'author', "author",
    'coverImage', "coverImage", 'content', "content", 'blocks', "blocks", 'translations', "translations"
  ))
WHERE "status" = 'PUBLISHED';
