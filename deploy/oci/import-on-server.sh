#!/usr/bin/env bash
# One-shot: import SQL + storage archive, then migrate.
set -euo pipefail

SQL="${1:-}"
STORAGE_TAR="${2:-}"
ROOT="${ODAY_APP_ROOT:-/var/www/oday-os}"

if [[ -z "${SQL}" ]]; then
  echo "Usage: sudo bash import-on-server.sh /tmp/pre_oci.sql [/tmp/storage-app.tar.gz]" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bash "${SCRIPT_DIR}/import-database.sh" "${SQL}"
if [[ -n "${STORAGE_TAR}" && -f "${STORAGE_TAR}" ]]; then
  bash "${SCRIPT_DIR}/rsync-storage-app.sh" "${STORAGE_TAR}"
fi

sudo -u deploy bash -lc "cd '${ROOT}' && php artisan migrate --force"
sudo -u deploy bash -lc "cd '${ROOT}' && php artisan migrate:status | tail -n 5"
echo "Import pipeline complete."