#!/usr/bin/env bash
set -euo pipefail

BASE="${1:-}"
if [[ -z "${BASE}" ]]; then
  echo "Usage: bash smoke-test.sh https://your-app.up.railway.app" >&2
  exit 1
fi

BASE="${BASE%/}"
ORIGIN="${SMOKE_ORIGIN:-https://oday-os-two.vercel.app}"

echo "=== Health ==="
curl -fsS "${BASE}/api/oday/mobile/health"

echo ""
echo "=== CORS preflight from Vercel origin ==="
code=$(curl -s -o /dev/null -w '%{http_code}' -X OPTIONS "${BASE}/api/oday/mobile/health" \
  -H "Origin: ${ORIGIN}" \
  -H "Access-Control-Request-Method: GET")
echo "OPTIONS status: ${code} (expect 200)"
curl -s -D - -o /dev/null -X OPTIONS "${BASE}/api/oday/mobile/health" \
  -H "Origin: ${ORIGIN}" \
  -H "Access-Control-Request-Method: GET" | grep -i access-control-allow-origin || true

echo ""
echo "=== CORS blocked evil origin ==="
evil=$(curl -s -o /dev/null -w '%{http_code}' -X OPTIONS "${BASE}/api/oday/mobile/health" \
  -H "Origin: https://evil.example" \
  -H "Access-Control-Request-Method: GET")
echo "evil OPTIONS: ${evil} (expect 403)"

echo ""
echo "=== Restore still disabled ==="
curl -s -o /dev/null -w "restore POST: %{http_code}\n" -X POST "${BASE}/api/backup/restore" \
  -H "Content-Type: application/json" -d '{}'

echo "Done."