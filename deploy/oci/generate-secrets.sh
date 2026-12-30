#!/usr/bin/env bash
# Print random values for .env secrets (copy into env.production.template).
set -euo pipefail

gen() { openssl rand -base64 32 | tr -d '/+=' | head -c 43; }

echo "CRON_SECRET=$(gen)"
echo "UPDATE_SECRET=$(gen)"
echo "BACKUP_ENCRYPTION_KEY=$(gen)"
echo "ODAY_DASHBOARD_TOKEN=$(gen)"
echo "# DB_PASSWORD=$(gen)"