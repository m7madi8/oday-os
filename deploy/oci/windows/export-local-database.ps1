# Verified export of local ninja DB + storage/app for OCI migration.
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$OutDir = Join-Path $Root "storage\exports\oci-migration"
$Stamp = Get-Date -Format "yyyyMMdd_HHmmss"

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$envFile = Join-Path $Root ".env"
if (-not (Test-Path $envFile)) {
    throw "Missing .env at $envFile"
}

$dbName = "ninja"
$dbUser = "ninja"
$dbPass = "ninja"
$dbHost = "127.0.0.1"
$dbPort = "3306"

Get-Content $envFile | ForEach-Object {
    if ($_ -match '^\s*DB_DATABASE=(.+)$') { $dbName = $Matches[1].Trim() }
    if ($_ -match '^\s*DB_USERNAME=(.+)$') { $dbUser = $Matches[1].Trim() }
    if ($_ -match '^\s*DB_PASSWORD=(.+)$') { $dbPass = $Matches[1].Trim() }
    if ($_ -match '^\s*DB_HOST=(.+)$') { $dbHost = $Matches[1].Trim() }
    if ($_ -match '^\s*DB_PORT=(.+)$') { $dbPort = $Matches[1].Trim() }
}

$sqlFile = Join-Path $OutDir "pre_oci_$Stamp.sql"
$manifest = Join-Path $OutDir "pre_oci_$Stamp.manifest.json"
$storageTar = Join-Path $OutDir "storage-app_$Stamp.tar.gz"

Write-Host "Exporting database $dbName ..."

$docker = Get-Command docker -ErrorAction SilentlyContinue
if ($docker -and (docker ps --format '{{.Names}}' 2>$null) -match 'mysql') {
    $container = (docker ps --format '{{.Names}}' | Where-Object { $_ -match 'mysql' -and $_ -notmatch 'postgres' } | Select-Object -First 1)
    if (-not $container) { throw 'No MySQL container running (docker compose up -d mysql).' }
    docker exec $container mysqldump --host=127.0.0.1 --port=3306 "-u$dbUser" "-p$dbPass" --no-tablespaces --single-transaction --routines --triggers $dbName -r /tmp/oday_dump.sql
    if ($LASTEXITCODE -ne 0) { throw "mysqldump inside container failed" }
    docker cp "${container}:/tmp/oday_dump.sql" $sqlFile
    docker exec $container rm -f /tmp/oday_dump.sql
}
else {
    $mysqlDump = Get-Command mysqldump -ErrorAction SilentlyContinue
    if (-not $mysqlDump) {
        throw "mysqldump not found. Start Docker MySQL (docker compose up -d) or install MySQL client tools."
    }
    & mysqldump -h $dbHost -P $dbPort -u$dbUser -p$dbPass --no-tablespaces --single-transaction --routines --triggers $dbName |
        Set-Content -Path $sqlFile -Encoding utf8
}

$appKeyLine = (Select-String -Path $envFile -Pattern '^\s*APP_KEY=' | Select-Object -First 1).Line
$stats = @{
    exported_at_utc = (Get-Date).ToUniversalTime().ToString("o")
    database        = $dbName
    sql_file        = (Split-Path -Leaf $sqlFile)
    sql_bytes       = (Get-Item $sqlFile).Length
    app_key_present = [bool]$appKeyLine
    migrations_hint = "Run on target: php artisan migrate:status"
}
$stats | ConvertTo-Json | Set-Content -Path $manifest -Encoding utf8

$storageApp = Join-Path $Root "storage\app"
if (Test-Path $storageApp) {
    if (Get-Command tar -ErrorAction SilentlyContinue) {
        Push-Location (Join-Path $Root "storage")
        tar -czf $storageTar app
        Pop-Location
        $stats.storage_tar = (Split-Path -Leaf $storageTar)
        $stats | ConvertTo-Json | Set-Content -Path $manifest -Encoding utf8
    }
    else {
        Write-Warning "tar not available — zip storage/app manually for upload."
    }
}

Write-Host ""
Write-Host "Export complete:"
Write-Host "  $sqlFile"
if (Test-Path $storageTar) { Write-Host "  $storageTar" }
Write-Host "  $manifest"
Write-Host ""
Write-Host "Copy APP_KEY from .env into OCI .env before go-live."
Write-Host "Upload to OCI: scp files to deploy@<ip>:/tmp/ then import-database.sh"