#!/usr/bin/env bash
set -euo pipefail

BASE="${1:-}"
if [[ -z "${BASE}" ]]; then
  echo "Usage: bash smoke-test.sh https://203-0-113-10.sslip.io" >&2
  exit 1
fi

BASE="${BASE%/}"

echo "=== HTTP must be rejected or redirected (expect not 200 JSON on http API) ==="
code=$(curl -s -o /dev/null -w '%{http_code}' "http://${BASE#https://}/api/oday/mobile/health" || true)
echo "http health status: ${code}"

echo "=== HTTPS health ==="
curl -fsS "${BASE}/api/oday/mobile/health" | head -c 500
echo ""

echo "=== HTTPS without trusted forward must not fake secure (426 on plain if hit PHP directly — via nginx should be TLS) ==="
curl -fsS -o /dev/null -w "https health: %{http_code}\n" "${BASE}/api/oday/mobile/health"

echo "=== Backup restore still disabled ==="
restore_code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "${BASE}/api/backup/restore" \
  -H 'Content-Type: application/json' -d '{}')
echo "POST /api/backup/restore: ${restore_code} (expect 401/403/409 without auth)"

echo "Smoke test finished."