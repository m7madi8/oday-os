#!/usr/bin/env bash
set -euo pipefail

ODAY_APP_ROOT="${ODAY_APP_ROOT:-/var/www/oday-os}"
BACKUP_ROOT="${ODAY_BACKUP_ROOT:-/var/backups/oday-os}"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
DEST="${BACKUP_ROOT}/${stamp}"

DB_NAME="${DB_NAME:-ninja}"
DB_USER="${DB_USER:-ninja}"

install -d -m 0700 "${DEST}"

if [[ -f "${ODAY_APP_ROOT}/.env" ]]; then
  # shellcheck disable=SC1091
  set -a && source <(grep -E '^DB_' "${ODAY_APP_ROOT}/.env" | sed 's/\r$//') && set +a
fi

mysqldump -u"${DB_USER}" -p"${DB_PASSWORD:-${DB_PASS:-}}" \
  --single-transaction --routines --triggers "${DB_NAME}" \
  > "${DEST}/database.sql"

tar -czf "${DEST}/storage-app.tar.gz" -C "${ODAY_APP_ROOT}/storage" app

sha256sum "${DEST}/database.sql" "${DEST}/storage-app.tar.gz" > "${DEST}/SHA256SUMS"
find "${BACKUP_ROOT}" -maxdepth 1 -type d -mtime +14 -exec rm -rf {} + 2>/dev/null || true

echo "Backup written to ${DEST}"