-- Revoke previously issued sessions after password or account-security changes.
ALTER TABLE "PlatformAdmin"
ADD COLUMN "authVersion" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "User"
ADD COLUMN "authVersion" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "Customer"
ADD COLUMN "authVersion" INTEGER NOT NULL DEFAULT 1;
