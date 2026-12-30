#!/usr/bin/env bash
# Import operator mysqldump into local MySQL (OCI). Does NOT drop database by default.
set -euo pipefail

DUMP_FILE="${1:-}"
DB_NAME="${DB_NAME:-ninja}"
DB_USER="${DB_USER:-ninja}"

if [[ -z "${DUMP_FILE}" || ! -f "${DUMP_FILE}" ]]; then
  echo "Usage: sudo bash import-database.sh /path/to/pre_oci_dump.sql" >&2
  exit 1
fi

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root." >&2
  exit 1
fi

echo "Importing into ${DB_NAME}..."
mysql "${DB_NAME}" < "${DUMP_FILE}"
echo "Import complete. Run as deploy: cd /var/www/oday-os && php artisan migrate --force"
echo "Verify: php artisan migrate:status | tail"