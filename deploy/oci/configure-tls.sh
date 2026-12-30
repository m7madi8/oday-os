#!/usr/bin/env bash
# Obtain Let's Encrypt cert via sslip.io hostname and enable HTTPS Nginx site.
set -euo pipefail

ODAY_APP_ROOT="${ODAY_APP_ROOT:-/var/www/oday-os}"
PUBLIC_IP="${ODAY_PUBLIC_IP:-}"
ODAY_API_HOST="${ODAY_API_HOST:-}"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root." >&2
  exit 1
fi

if [[ -z "${ODAY_API_HOST}" && -n "${PUBLIC_IP}" ]]; then
  ODAY_API_HOST="${PUBLIC_IP//./-}.sslip.io"
fi

if [[ -z "${ODAY_API_HOST}" ]]; then
  echo "Set ODAY_API_HOST (e.g. 203-0-113-10.sslip.io) or ODAY_PUBLIC_IP." >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

sed -i "s/server_name _;/server_name ${ODAY_API_HOST};/" /etc/nginx/sites-available/oday-os
nginx -t && systemctl reload nginx

EMAIL="${ODAY_LETSENCRYPT_EMAIL:-}"
if [[ -z "${EMAIL}" ]]; then
  echo "Set ODAY_LETSENCRYPT_EMAIL for Let's Encrypt." >&2
  exit 1
fi
certbot --nginx -d "${ODAY_API_HOST}" --non-interactive --agree-tos -m "${EMAIL}" --redirect

cp "${SCRIPT_DIR}/nginx/oday-os-ssl.conf" /etc/nginx/sites-available/oday-os-ssl-snippet
# Certbot injects ssl paths; ensure we still pass forwarded proto
if ! grep -q 'X-Forwarded-Proto' /etc/nginx/sites-enabled/oday-os 2>/dev/null; then
  sed -i '/include snippets\/snakeoil.conf/d' /etc/nginx/sites-available/oday-os || true
fi

nginx -t && systemctl reload nginx

echo "API base URL: https://${ODAY_API_HOST}"
echo "Update .env: APP_URL=https://${ODAY_API_HOST}"
echo "Update Vercel: VITE_ODAY_API_URL=https://${ODAY_API_HOST}"
echo "TRUSTED_PROXIES=127.0.0.1"