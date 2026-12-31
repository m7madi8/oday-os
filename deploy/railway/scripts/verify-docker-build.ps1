# Local full Docker build when Docker Desktop TLS interception breaks Composer downloads.
# Requires host vendor/ (run: .\scripts\composer-use-bundled-ca.ps1 install).
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$ignorePath = Join-Path $Root '.dockerignore'
$backup = "$ignorePath.bak.verify"
if (-not (Test-Path (Join-Path $Root 'vendor\autoload.php'))) {
    Write-Error 'Missing vendor/. Run: .\scripts\composer-use-bundled-ca.ps1 install'
}
Copy-Item $ignorePath $backup -Force
try {
    (Get-Content $ignorePath) | Where-Object { $_ -ne 'vendor' } | Set-Content $ignorePath
    docker build -f (Join-Path $Root 'deploy\railway\Dockerfile') `
        --target local-verify `
        -t oday-os-api:test `
        $Root
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    docker run --rm oday-os-api:test composer diagnose --no-interaction
    docker run --rm oday-os-api:test php -r "echo openssl_get_cert_locations()['default_cert_file'], PHP_EOL;"
} finally {
    Move-Item -Force $backup $ignorePath
}