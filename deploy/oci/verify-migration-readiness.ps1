# Pre-flight before uploading dump to OCI.
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$envPath = Join-Path $Root '.env'

if (-not (Test-Path $envPath)) { throw "No .env" }

$appKey = (Select-String -Path $envPath -Pattern '^\s*APP_KEY=base64:' | Select-Object -First 1)
if (-not $appKey) {
    Write-Warning "APP_KEY not set in .env — required on OCI when migrating existing data."
}
else {
    Write-Host "APP_KEY present (value not printed)."
}

$exports = Join-Path $Root 'storage\exports\oci-migration'
if (Test-Path $exports) {
    Get-ChildItem $exports -Filter 'pre_oci_*.manifest.json' |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1 |
        ForEach-Object { Get-Content $_.FullName }
}
else {
    Write-Host "Run deploy\oci\windows\export-local-database.ps1 first."
}