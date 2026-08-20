#!/usr/bin/env sh
set -eu

: "${DATABASE_URL:?DATABASE_URL is required}"
: "${BACKUP_DIR:?BACKUP_DIR is required and must be a dedicated directory}"

case "$BACKUP_DIR" in
  /|"$HOME"|.)
    echo "Refusing unsafe BACKUP_DIR: $BACKUP_DIR" >&2
    exit 2
    ;;
esac

retention_days="${BACKUP_RETENTION_DAYS:-14}"
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"
backup_dir="$(cd "$BACKUP_DIR" && pwd -P)"
tmp_file="$backup_dir/.sitebuilder-$timestamp.dump.partial"
backup_file="$backup_dir/sitebuilder-$timestamp.dump"

cleanup() {
  rm -f -- "$tmp_file"
}
trap cleanup EXIT INT TERM

umask 077
pg_dump \
  --dbname="$DATABASE_URL" \
  --format=custom \
  --compress=6 \
  --no-owner \
  --no-acl \
  --file="$tmp_file"

# A corrupt/truncated archive must never be promoted to the retained backup set.
pg_restore --list "$tmp_file" >/dev/null
mv -- "$tmp_file" "$backup_file"
sha256sum "$backup_file" >"$backup_file.sha256"

# Only prune this application's timestamped files inside the validated directory.
find "$backup_dir" -maxdepth 1 -type f \
  \( -name 'sitebuilder-*.dump' -o -name 'sitebuilder-*.dump.sha256' \) \
  -mtime "+$retention_days" -delete

echo "$backup_file"
