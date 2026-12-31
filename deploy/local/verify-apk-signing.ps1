# Compare signing certificates between two APKs (upgrade compatibility).
param(
  [string]$InstalledApk = (Join-Path $PSScriptRoot '..\..\oday-mobile\release\ODAY-OS-1.1.0-production.apk'),
  [string]$CandidateApk = (Join-Path $PSScriptRoot '..\..\oday-mobile\release\ODAY-OS-1.2.0-vc4-production.apk')
)

$ErrorActionPreference = 'Stop'
$keytool = Get-Command keytool -ErrorAction SilentlyContinue
if (-not $keytool) {
  Write-Warning 'keytool not on PATH — install JDK or Android build-tools.'
  exit 2
}

function Get-ApkSignerSummary([string]$apk) {
  if (-not (Test-Path $apk)) { throw "Missing APK: $apk" }
  $out = & keytool -printcert -jarfile $apk 2>&1 | Out-String
  $sha = if ($out -match 'SHA256:\s*([0-9A-F:]+)') { $Matches[1] } else { 'unknown' }
  $owner = if ($out -match 'Owner:\s*(.+)') { $Matches[1].Trim() } else { 'unknown' }
  return [pscustomobject]@{ Apk = $apk; Sha256 = $sha; Owner = $owner; Raw = $out }
}

$old = Get-ApkSignerSummary $InstalledApk
$new = Get-ApkSignerSummary $CandidateApk

Write-Host "Installed: $($old.Sha256)"
Write-Host "Candidate: $($new.Sha256)"

if ($old.Sha256 -eq $new.Sha256 -and $old.Sha256 -ne 'unknown') {
  Write-Host 'PASS: Same signing certificate — in-place upgrade allowed.'
  exit 0
}

Write-Host 'FAIL: Certificates differ — user must uninstall before sideloading the new APK.'
exit 1