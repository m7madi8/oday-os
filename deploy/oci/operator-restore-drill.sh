#!/usr/bin/env bash
# Restore drill into a SEPARATE database name — never overwrites production ninja.
set -euo pipefail

BACKUP_DIR="${1:-}"
RECOVERY_DB="${RECOVERY_DB:-ninja_recovery_drill}"

if [[ -z "${BACKUP_DIR}" || ! -d "${BACKUP_DIR}" ]]; then
  echo "Usage: sudo bash operator-restore-drill.sh /var/backups/oday-os/YYYYMMDDTHHMMSSZ" >&2
  exit 1
fi

DUMP="${BACKUP_DIR}/database.sql"
TAR="${BACKUP_DIR}/storage-app.tar.gz"

mysql -e "DROP DATABASE IF EXISTS \`${RECOVERY_DB}\`;"
mysql -e "CREATE DATABASE \`${RECOVERY_DB}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql "${RECOVERY_DB}" < "${DUMP}"

echo "Recovery DB ${RECOVERY_DB} loaded. Compare migrations:"
mysql -N -e "SELECT COUNT(*) FROM migrations" "${RECOVERY_DB}" || true

if [[ -f "${TAR}" ]]; then
  echo "Extract storage drill copy manually to a temp path and verify document SHA256 per DISASTER_RECOVERY_RUNBOOK.md"
fi

echo "Drop drill DB when done: mysql -e 'DROP DATABASE \`${RECOVERY_DB}\`'"