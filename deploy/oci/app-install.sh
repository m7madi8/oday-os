#!/usr/bin/env bash
set -euo pipefail

ODAY_APP_ROOT="${ODAY_APP_ROOT:-/var/www/oday-os}"
PHP_BIN="${PHP_BIN:-php}"

cd "${ODAY_APP_ROOT}"

if [[ ! -f .env ]]; then
  echo "Missing .env — copy deploy/oci/env.production.template first." >&2
  exit 1
fi

composer install --no-dev --optimize-autoloader --no-interaction

"${PHP_BIN}" artisan storage:link --force || true
chmod -R ug+rwx storage bootstrap/cache

bash deploy/oci/laravel-optimize.sh

echo "App install complete."