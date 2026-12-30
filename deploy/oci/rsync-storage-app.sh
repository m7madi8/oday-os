#!/usr/bin/env bash
set -euo pipefail

ARCHIVE="${1:-}"
ODAY_APP_ROOT="${ODAY_APP_ROOT:-/var/www/oday-os}"
TARGET="${ODAY_APP_ROOT}/storage/app"

if [[ -z "${ARCHIVE}" || ! -f "${ARCHIVE}" ]]; then
  echo "Usage: sudo bash rsync-storage-app.sh /path/to/storage-app.tar.gz" >&2
  exit 1
fi

tmp=$(mktemp -d)
trap 'rm -rf "${tmp}"' EXIT

tar -xzf "${ARCHIVE}" -C "${tmp}"
shopt -s dotglob nullglob
src="${tmp}"
if [[ -d "${tmp}/app" ]]; then src="${tmp}/app"; fi
if [[ -d "${tmp}/storage/app" ]]; then src="${tmp}/storage/app"; fi

install -d -m 0750 -o www-data -g www-data "${TARGET}"
rsync -a "${src}/" "${TARGET}/"
chown -R www-data:www-data "${TARGET}"
echo "storage/app restored under ${TARGET}"