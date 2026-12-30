#!/usr/bin/env bash
# Create required Laravel storage paths without overwriting volume data.
set -euo pipefail

ROOT="${ODAY_APP_ROOT:-/var/www/html}"
STORAGE="${ROOT}/storage"

dirs=(
  "${STORAGE}/app"
  "${STORAGE}/app/public"
  "${STORAGE}/framework/cache"
  "${STORAGE}/framework/sessions"
  "${STORAGE}/framework/views"
  "${STORAGE}/logs"
  "${ROOT}/bootstrap/cache"
)

for dir in "${dirs[@]}"; do
  if [[ ! -d "${dir}" ]]; then
    mkdir -p "${dir}"
  fi
done

chown -R www-data:www-data "${STORAGE}" "${ROOT}/bootstrap/cache" 2>/dev/null || true
chmod -R ug+rwx "${STORAGE}" "${ROOT}/bootstrap/cache" 2>/dev/null || true