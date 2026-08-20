// Bump this contract in the same change that adds a migration. Readiness uses
// it to prevent an application revision from receiving traffic before its
// required schema has been applied.
export const REQUIRED_MIGRATION =
  process.env.REQUIRED_MIGRATION ??
  '20260820144500_add_content_revisions';

export const RELEASE =
  process.env.RELEASE_SHA?.trim() ||
  process.env.APP_VERSION?.trim() ||
  'development';
