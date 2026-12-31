# Optional: run before composer on Windows when the system CA store fails TLS (local dev only).
# Does not modify composer.json. Railway/Docker uses /etc/ssl/certs/ca-certificates.crt.
$Root = Split-Path -Parent $PSScriptRoot
$Ca = Join-Path $Root 'cacert.pem'
if (-not (Test-Path $Ca)) {
    Write-Error "Missing $Ca"
}
$env:COMPOSER_CAFILE = $Ca
$env:SSL_CERT_FILE = $Ca
$env:CURL_CA_BUNDLE = $Ca
Write-Host "COMPOSER_CAFILE=$Ca"
if ($args.Count -gt 0) {
    & composer @args
} else {
    Write-Host "Run: composer install   (in this shell, or dot-source this script)"
}