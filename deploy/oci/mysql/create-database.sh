#!/usr/bin/env bash
set -euo pipefail

DB_NAME="${DB_NAME:-ninja}"
DB_USER="${DB_USER:-ninja}"
DB_PASS="${DB_PASS:-}"

if [[ -z "${DB_PASS}" ]]; then
  echo "Set DB_PASS to the password you will put in .env" >&2
  exit 1
fi

mysql -e "CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -e "CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS}';"
mysql -e "GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';"
mysql -e "FLUSH PRIVILEGES;"
echo "Database ${DB_NAME} and user ${DB_USER}@localhost ready."