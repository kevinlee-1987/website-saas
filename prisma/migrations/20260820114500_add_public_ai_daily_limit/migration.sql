ALTER TABLE "Site"
ADD COLUMN "publicAiDailyRequestLimit" INTEGER NOT NULL DEFAULT 100;

CREATE TABLE "PublicAiDailyUsage" (
    "siteId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "requestCount" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "PublicAiDailyUsage_pkey" PRIMARY KEY ("siteId", "day")
);

ALTER TABLE "PublicAiDailyUsage"
ADD CONSTRAINT "PublicAiDailyUsage_siteId_fkey"
FOREIGN KEY ("siteId") REFERENCES "Site"("id") ON DELETE CASCADE ON UPDATE CASCADE;
