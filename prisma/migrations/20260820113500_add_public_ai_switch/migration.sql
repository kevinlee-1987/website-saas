-- Preserve existing storefront behavior, but make anonymous AI opt-in for new sites.
ALTER TABLE "Site"
ADD COLUMN "publicAiEnabled" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "Site"
ALTER COLUMN "publicAiEnabled" SET DEFAULT false;
