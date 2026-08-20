param(
  [string]$Container = "sitebuilder_db",
  [string]$SourceDatabase = "sitebuilder",
  [string]$DatabaseUser = "sitebuilder",
  # Empty -> auto-detect the newest folder under prisma/migrations.
  # A hard-coded name goes stale on every new migration, and the drill would then
  # verify a migration that is no longer the latest, which defeats its purpose.
  [string]$RequiredMigration = ""
)

$ErrorActionPreference = "Stop"

if (-not $RequiredMigration) {
  $migrationsDir = Join-Path $PSScriptRoot "..\..\prisma\migrations"
  if (-not (Test-Path -LiteralPath $migrationsDir)) { throw "migrations directory not found: $migrationsDir" }
  $latest = Get-ChildItem -LiteralPath $migrationsDir -Directory |
    Where-Object { $_.Name -match '^[0-9]{14}_' } |
    Sort-Object Name |
    Select-Object -Last 1
  if (-not $latest) { throw "no migrations found" }
  $RequiredMigration = $latest.Name
  Write-Output "required_migration_autodetected=$RequiredMigration"
}
if ($Container -notmatch '^[a-zA-Z0-9][a-zA-Z0-9_.-]+$') { throw "Unsafe container name" }
if ($SourceDatabase -notmatch '^[a-zA-Z0-9_]+$') { throw "Unsafe source database name" }
if ($DatabaseUser -notmatch '^[a-zA-Z0-9_]+$') { throw "Unsafe database user" }
if ($RequiredMigration -notmatch '^[a-zA-Z0-9_]+$') { throw "Unsafe migration name" }

$suffix = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds().ToString() + "_" + $PID
$verifyDatabase = "sitebuilder_verify_$suffix"
$containerBackup = "/tmp/sitebuilder_verify_$suffix.dump"
$workDirectory = Join-Path ([System.IO.Path]::GetTempPath()) "sitebuilder-backup-$suffix"
$hostBackup = Join-Path $workDirectory "sitebuilder.dump"
New-Item -ItemType Directory -Path $workDirectory | Out-Null

try {
  & docker exec $Container pg_dump -U $DatabaseUser -d $SourceDatabase -Fc -f $containerBackup
  if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
  & docker cp "${Container}:${containerBackup}" $hostBackup
  if ($LASTEXITCODE -ne 0) { throw "docker cp failed" }
  $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $hostBackup).Hash
  if (-not $hash) { throw "Backup checksum missing" }

  & docker exec $Container pg_restore --list $containerBackup | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Archive validation failed" }
  & docker exec $Container createdb -U $DatabaseUser $verifyDatabase
  if ($LASTEXITCODE -ne 0) { throw "Temporary database creation failed" }
  & docker exec $Container pg_restore -U $DatabaseUser -d $verifyDatabase --exit-on-error --no-owner --no-acl $containerBackup
  if ($LASTEXITCODE -ne 0) { throw "Restore failed" }

  $migrationSql = 'SELECT count(*) FROM "_prisma_migrations" WHERE migration_name = ''{0}'' AND finished_at IS NOT NULL AND rolled_back_at IS NULL;' -f $RequiredMigration
  $migrationCount = $migrationSql | & docker exec -i $Container psql -U $DatabaseUser -d $verifyDatabase -XAt
  if ($LASTEXITCODE -ne 0 -or $migrationCount.Trim() -ne "1") { throw "Required migration invariant failed" }
  $tableCount = & docker exec $Container psql -U $DatabaseUser -d $verifyDatabase -XAt -c "SELECT count(*) FROM pg_class WHERE relname IN ('User','Tenant','Subscription') AND relkind = 'r';"
  if ($LASTEXITCODE -ne 0 -or $tableCount.Trim() -ne "3") { throw "Critical table invariant failed" }
  $countsSql = 'SELECT ''users='' || count(*) FROM "User" UNION ALL SELECT ''tenants='' || count(*) FROM "Tenant" UNION ALL SELECT ''subscriptions='' || count(*) FROM "Subscription";'
  $counts = $countsSql | & docker exec -i $Container psql -U $DatabaseUser -d $verifyDatabase -XAt
  if ($LASTEXITCODE -ne 0) { throw "Data invariant query failed" }

  Write-Output "backup_sha256=$hash"
  $counts | Write-Output
  Write-Output "restore_verification=passed"
}
finally {
  & docker exec $Container dropdb -U $DatabaseUser --if-exists --force $verifyDatabase 2>$null | Out-Null
  & docker exec $Container rm -f $containerBackup 2>$null | Out-Null
  if ((Test-Path -LiteralPath $workDirectory) -and $workDirectory.StartsWith([System.IO.Path]::GetTempPath(), [System.StringComparison]::OrdinalIgnoreCase)) {
    Remove-Item -LiteralPath $workDirectory -Recurse -Force
  }
}
