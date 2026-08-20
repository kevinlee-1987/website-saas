CREATE TYPE "SubscriptionStatus" AS ENUM (
  'TRIALING',
  'ACTIVE',
  'PAST_DUE',
  'SUSPENDED',
  'CANCELED',
  'EXPIRED'
);

CREATE TABLE "Subscription" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "planKey" TEXT NOT NULL,
  "status" "SubscriptionStatus" NOT NULL DEFAULT 'TRIALING',
  "entitlements" JSONB NOT NULL,
  "trialEndsAt" TIMESTAMP(3),
  "currentPeriodStart" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "currentPeriodEnd" TIMESTAMP(3),
  "graceEndsAt" TIMESTAMP(3),
  "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "Subscription_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SubscriptionEvent" (
  "id" TEXT NOT NULL,
  "subscriptionId" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "requestFingerprint" TEXT NOT NULL,
  "actorId" TEXT,
  "resultVersion" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "SubscriptionEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Subscription_tenantId_key" ON "Subscription"("tenantId");
CREATE INDEX "Subscription_status_idx" ON "Subscription"("status");
CREATE INDEX "Subscription_planKey_idx" ON "Subscription"("planKey");
CREATE UNIQUE INDEX "SubscriptionEvent_idempotencyKey_key" ON "SubscriptionEvent"("idempotencyKey");
CREATE INDEX "SubscriptionEvent_subscriptionId_createdAt_idx" ON "SubscriptionEvent"("subscriptionId", "createdAt");

ALTER TABLE "Subscription"
  ADD CONSTRAINT "Subscription_tenantId_fkey"
  FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SubscriptionEvent"
  ADD CONSTRAINT "SubscriptionEvent_subscriptionId_fkey"
  FOREIGN KEY ("subscriptionId") REFERENCES "Subscription"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Existing workspaces retain their current commercial availability. New
-- workspaces receive a bounded trial in application code.
INSERT INTO "Subscription" (
  "id",
  "tenantId",
  "planKey",
  "status",
  "entitlements",
  "currentPeriodStart",
  "createdAt",
  "updatedAt"
)
SELECT
  'sub_' || md5(random()::text || clock_timestamp()::text || t."id"),
  t."id",
  CASE WHEN t."plan" IN ('free', 'pro', 'enterprise') THEN t."plan" ELSE 'free' END,
  CASE
    WHEN t."status" = 'SUSPENDED' THEN 'SUSPENDED'::"SubscriptionStatus"
    WHEN t."status" = 'CANCELLED' THEN 'CANCELED'::"SubscriptionStatus"
    ELSE 'ACTIVE'::"SubscriptionStatus"
  END,
  CASE
    WHEN t."plan" = 'enterprise' THEN '{"members":-1,"customDomains":-1,"products":-1,"pages":-1,"forms":-1,"publicAi":true}'::jsonb
    WHEN t."plan" = 'pro' THEN '{"members":10,"customDomains":3,"products":1000,"pages":100,"forms":20,"publicAi":true}'::jsonb
    ELSE '{"members":1,"customDomains":0,"products":25,"pages":10,"forms":1,"publicAi":false}'::jsonb
  END,
  t."createdAt",
  t."createdAt",
  CURRENT_TIMESTAMP
FROM "Tenant" t;
