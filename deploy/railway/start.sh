#!/usr/bin/env bash
set -euo pipefail

cd /var/www/html

# Storage volume may be empty on first boot; never delete existing files.
bash deploy/railway/init-storage.sh

# Railway injects PORT; Nginx listens on 8080 by default and substitutes at runtime.
export PORT="${PORT:-8080}"
sed -i "s/listen 8080;/listen ${PORT};/" /etc/nginx/sites-available/default

if [[ "${ODAY_RUN_MIGRATIONS_ON_BOOT:-false}" == "true" ]]; then
  php artisan migrate --force --no-interaction || true
fi

if [[ -f .env ]] || [[ -n "${APP_KEY:-}" ]]; then
  php artisan package:discover --ansi || true
  php artisan config:cache || true
  php artisan route:cache || true
  php artisan view:cache || true
fi

echo "Starting Nginx, PHP-FPM, and Laravel schedule:work (single scheduler)..."
exec /usr/bin/supervisord -n -c /etc/supervisor/supervisord.conf