#!/usr/bin/env sh
set -eu

: "${ADMIN_DATABASE_URL:?ADMIN_DATABASE_URL must point to the postgres maintenance database}"
: "${REQUIRED_MIGRATION:=20260822010000_add_domain_txt_prevalidation}"

backup_file="${1:?usage: verify-postgres-backup.sh /absolute/path/to/backup.dump}"
case "$backup_file" in
  /*) ;;
  *) echo "Backup path must be absolute" >&2; exit 2 ;;
esac
test -f "$backup_file"
test -f "$backup_file.sha256"

sha256sum --check "$backup_file.sha256"
pg_restore --list "$backup_file" >/dev/null

verify_db="sitebuilder_verify_$(date -u +%Y%m%d%H%M%S)_$$"
base_url="${ADMIN_DATABASE_URL%%\?*}"
case "$ADMIN_DATABASE_URL" in
  *\?*) query="?${ADMIN_DATABASE_URL#*\?}" ;;
  *) query="" ;;
esac
server_url="${base_url%/*}"
verify_url="$server_url/$verify_db$query"

cleanup() {
  dropdb --if-exists --force --maintenance-db="$ADMIN_DATABASE_URL" "$verify_db" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

createdb --maintenance-db="$ADMIN_DATABASE_URL" "$verify_db"
pg_restore --exit-on-error --no-owner --no-acl --dbname="$verify_url" "$backup_file"

critical_tables="$(psql "$verify_url" -XAtv ON_ERROR_STOP=1 -c \
  "SELECT count(*) FROM (VALUES ('\"User\"'::regclass), ('\"Tenant\"'::regclass), ('\"Subscription\"'::regclass)) AS required(table_name);")"
test "$critical_tables" = "3"

migration_ok="$(psql "$verify_url" -XAtv ON_ERROR_STOP=1 -v required_migration="$REQUIRED_MIGRATION" -c \
  "SELECT count(*) FROM \"_prisma_migrations\" WHERE migration_name = :'required_migration' AND finished_at IS NOT NULL AND rolled_back_at IS NULL;")"
test "$migration_ok" = "1"

psql "$verify_url" -XAtv ON_ERROR_STOP=1 -c \
  "SELECT 'users=' || count(*) FROM \"User\" UNION ALL SELECT 'tenants=' || count(*) FROM \"Tenant\" UNION ALL SELECT 'subscriptions=' || count(*) FROM \"Subscription\";"
echo "Restore verification passed in disposable database $verify_db"
