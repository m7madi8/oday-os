#!/usr/bin/env bash
set -euo pipefail

ODAY_APP_ROOT="${ODAY_APP_ROOT:-/var/www/oday-os}"
PHP_BIN="${PHP_BIN:-php}"

cd "${ODAY_APP_ROOT}"

"${PHP_BIN}" artisan config:cache
"${PHP_BIN}" artisan route:cache
"${PHP_BIN}" artisan view:cache

"${PHP_BIN}" artisan schedule:list | head -n 20 || true

echo "Laravel optimized."