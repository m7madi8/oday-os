#!/usr/bin/env bash
# Run inside app container or via `railway run` after volume is mounted.
set -euo pipefail

ARCHIVE="${1:-}"
ROOT="${ODAY_APP_ROOT:-/var/www/html}"
TARGET="${ROOT}/storage"

if [[ -z "${ARCHIVE}" || ! -f "${ARCHIVE}" ]]; then
  echo "Usage: bash import-storage.sh /path/to/storage-app.tar.gz" >&2
  exit 1
fi

tmp=$(mktemp -d)
trap 'rm -rf "${tmp}"' EXIT

tar -xzf "${ARCHIVE}" -C "${tmp}"
src="${tmp}/app"
if [[ ! -d "${src}" ]]; then
  echo "Archive must contain app/ at top or under storage/" >&2
  exit 1
fi

bash "${ROOT}/deploy/railway/init-storage.sh"
if command -v rsync >/dev/null 2>&1; then
  rsync -a --ignore-existing "${src}/" "${TARGET}/app/"
else
  shopt -s dotglob nullglob
  for path in "${src}"/*; do
  [[ -e "${path}" ]] || continue
  base=$(basename "${path}")
  if [[ ! -e "${TARGET}/app/${base}" ]]; then
    cp -a "${path}" "${TARGET}/app/${base}"
  fi
  done
fi
chown -R www-data:www-data "${TARGET}" 2>/dev/null || true
echo "Merged storage/app without overwriting existing files."