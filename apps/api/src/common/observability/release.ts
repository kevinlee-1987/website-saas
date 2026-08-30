import { LATEST_MIGRATION } from './required-migration.generated';

// prebuild regenerates LATEST_MIGRATION from prisma/migrations. The optional
// environment override may move the gate forward, but can never let a stale
// deployment value lower the schema required by this application artifact.
const configuredMigration = process.env.REQUIRED_MIGRATION?.trim();
export const REQUIRED_MIGRATION =
  configuredMigration && configuredMigration > LATEST_MIGRATION
    ? configuredMigration
    : LATEST_MIGRATION;

export const RELEASE =
  process.env.RELEASE_SHA?.trim() ||
  process.env.APP_VERSION?.trim() ||
  'development';
