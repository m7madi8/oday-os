$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
if (-not (Test-Path (Join-Path $Root 'artisan'))) {
  throw "Could not find repo root (artisan) from $PSScriptRoot"
}

$required = @(
  'deploy/railway/Dockerfile',
  'deploy/railway/railway.toml',
  'deploy/railway/start.sh',
  'deploy/railway/init-storage.sh',
  'deploy/railway/env.template',
  'app/Services/Oday/OdayCorsPolicy.php'
)

foreach ($rel in $required) {
  $p = Join-Path $Root $rel
  if (-not (Test-Path $p)) { throw "Missing $rel" }
}

$viteLeak = Select-String -Path (Join-Path $Root 'dashboard/src/**/*') -Pattern 'ODAY_DASHBOARD_TOKEN' -ErrorAction SilentlyContinue
if ($viteLeak) { throw 'ODAY_DASHBOARD_TOKEN must not appear in dashboard/src' }

$exports = Join-Path $Root 'storage/exports/oci-migration'
if (Test-Path $exports) {
  Get-ChildItem $exports -Filter '*.manifest.json' | Sort-Object LastWriteTime -Descending | Select-Object -First 1 | ForEach-Object {
    Write-Host "Latest export manifest: $($_.FullName)"
    Get-Content $_.FullName
  }
}

Write-Host "Railway repo validation OK."