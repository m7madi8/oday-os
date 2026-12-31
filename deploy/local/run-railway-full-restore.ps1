# Full MySQL + storage restore drill — isolated Docker on 127.0.0.1:3308 only.
$ErrorActionPreference = 'Stop'
$WarningPreference = 'SilentlyContinue'
if (Get-Variable -Name PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
    $PSNativeCommandUseErrorActionPreference = $false
}
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$Sql = Join-Path $Root 'storage\exports\railway-backups\production-20261231.sql'
$Tar = Join-Path $Root 'storage\exports\railway-backups\storage-20261231.tar.gz'
$LogDir = Join-Path $Root 'storage\exports\railway-backups'
$Extract = Join-Path $LogDir 'drill-restore-storage'

if (-not (Test-Path $Sql)) { throw "Missing $Sql" }
if (-not (Test-Path $Tar)) { throw "Missing $Tar" }

$rootPw = 'drill_root_local_only'
$db = 'railway_dr_recovery'

if (-not (docker inspect -f '{{.State.Running}}' oday-railway-drill-mysql 2>$null)) {
    docker rm -f oday-railway-drill-mysql 2>$null | Out-Null
    docker run -d --name oday-railway-drill-mysql `
        -p 127.0.0.1:3308:3306 `
        -e MYSQL_ROOT_PASSWORD=$rootPw `
        -v oday_railway_drill_mysql:/var/lib/mysql `
        mysql:8.0 | Out-Null
    $deadline = (Get-Date).AddMinutes(3)
    do {
        Start-Sleep 2
        docker exec oday-railway-drill-mysql mysqladmin ping -h 127.0.0.1 -uroot -p$rootPw 2>$null | Out-Null
    } while ($LASTEXITCODE -ne 0 -and (Get-Date) -lt $deadline)
}

cmd /c "docker exec oday-railway-drill-mysql mysql -uroot -p$rootPw -e `"DROP DATABASE IF EXISTS $db; CREATE DATABASE $db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`" 2>nul"
if ($LASTEXITCODE -ne 0) { throw 'QA MySQL recreate failed' }
docker cp $Sql oday-railway-drill-mysql:/tmp/oday-production.sql | Out-Null
docker exec oday-railway-drill-mysql sh -c "mysql -uroot -p$rootPw $db < /tmp/oday-production.sql" 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'SQL import failed' }

if (Test-Path $Extract) { Remove-Item -Recurse -Force $Extract }
New-Item -ItemType Directory -Force -Path $Extract | Out-Null
tar -xzf $Tar -C $Extract

$checks = @(
    "SELECT COUNT(*) AS tables_count FROM information_schema.tables WHERE table_schema='$db';",
    "SELECT COUNT(*) AS migration_rows FROM migrations;",
    "CHECK TABLE invoices, payments, documents, migrations;",
    "SELECT COUNT(*) AS companies FROM companies;",
    "SELECT COALESCE(SUM(amount),0) AS invoice_total FROM invoices;",
    "SELECT COALESCE(SUM(amount),0) AS payment_total FROM payments;"
)
$outFile = Join-Path $LogDir 'full-restore-drill.log'
$checks | ForEach-Object {
    docker exec oday-railway-drill-mysql mysql -uroot -p$rootPw $db -e $_ 2>&1
} | Tee-Object -FilePath $outFile

$env:ODAY_RAILWAY_DRILL = '1'
$env:ODAY_RAILWAY_DRILL_PORT = '3308'
$env:ODAY_RAILWAY_DRILL_DB = $db
$env:ODAY_RAILWAY_DRILL_ROOT_PASSWORD = $rootPw
Push-Location $Root
php vendor/phpunit/phpunit/phpunit -c phpunit.xml --filter RailwayFullRestoreDrillTest
Pop-Location
Write-Host "Drill log: $outFile"