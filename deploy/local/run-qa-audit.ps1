# Isolated ODAY OS QA audit — disposable MySQL on 127.0.0.1:3309 only.
# Does not touch ninja@3306 or Railway production.

$ErrorActionPreference = 'Stop'
$WarningPreference = 'SilentlyContinue'
if (Get-Variable -Name PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
    $PSNativeCommandUseErrorActionPreference = $false
}
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$LogDir = Join-Path $Root 'storage\exports\qa-audit'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

$env:ODAY_QA_AUDIT = '1'
$env:Path = (Join-Path $PSScriptRoot 'mysql-shim') + ';' + $env:Path

if (-not (docker inspect -f '{{.State.Running}}' oday-qa-audit-mysql 2>$null)) {
    docker rm -f oday-qa-audit-mysql 2>$null | Out-Null
    docker volume rm oday_qa_audit_mysql 2>$null | Out-Null
    docker run -d --name oday-qa-audit-mysql `
        -p 127.0.0.1:3309:3306 `
        -e MYSQL_ROOT_PASSWORD=qa_root_local_only `
        -e MYSQL_DATABASE=oday_qa_audit `
        -e MYSQL_USER=oday_qa `
        -e MYSQL_PASSWORD=qa_audit_local_only `
        -v oday_qa_audit_mysql:/var/lib/mysql `
        mysql:8.0 | Out-Null
    $deadline = (Get-Date).AddMinutes(3)
    do {
        Start-Sleep 2
        docker exec oday-qa-audit-mysql mysqladmin ping -h 127.0.0.1 -uoday_qa -pqa_audit_local_only 2>$null | Out-Null
    } while ($LASTEXITCODE -ne 0 -and (Get-Date) -lt $deadline)
}

$filteredSchema = Join-Path $LogDir 'db-ninja-03-schema.filtered.sql'
Get-Content (Join-Path $Root 'database\schema\db-ninja-03-schema.sql') |
    Where-Object { $_ -notmatch '999999\\- enable the sandbox mode' } |
    Set-Content -Encoding utf8 $filteredSchema

cmd /c "docker exec oday-qa-audit-mysql mysql -uroot -pqa_root_local_only -e `"DROP DATABASE IF EXISTS oday_qa_audit; CREATE DATABASE oday_qa_audit CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`" 2>nul"
if ($LASTEXITCODE -ne 0) { throw 'QA MySQL recreate failed' }
Get-Content $filteredSchema -Raw | & (Join-Path $PSScriptRoot 'mysql-shim\mysql.cmd') --database=oday_qa_audit | Out-Null

$env:DB_CONNECTION = 'db-ninja-03'
$env:DB_HOST = '127.0.0.1'
$env:DB_PORT = '3309'
$env:DB_DATABASE = 'oday_qa_audit'
$env:DB_USERNAME = 'root'
$env:DB_PASSWORD = 'qa_root_local_only'
$env:DB_HOST3 = $env:DB_HOST
$env:DB_PORT3 = $env:DB_PORT
$env:DB_DATABASE3 = $env:DB_DATABASE
$env:DB_USERNAME3 = $env:DB_USERNAME
$env:DB_PASSWORD3 = $env:DB_PASSWORD
php artisan migrate --force --no-interaction | Out-Null
php artisan db:seed --force --no-interaction | Out-Null

Push-Location $Root
try {
    php vendor/phpunit/phpunit/phpunit -c phpunit.qa-isolated.xml --testdox `
        2>&1 | Tee-Object -FilePath (Join-Path $LogDir 'phpunit-oday.log')

    Push-Location (Join-Path $Root 'dashboard')
    npm test -- --run 2>&1 | Tee-Object -FilePath (Join-Path $LogDir 'vitest-dashboard.log')
    Pop-Location

    Push-Location (Join-Path $Root 'oday-mobile')
    npm test -- --run 2>&1 | Tee-Object -FilePath (Join-Path $LogDir 'vitest-mobile.log')
    Pop-Location
}
finally {
    Pop-Location
}

Write-Host "Logs: $LogDir"