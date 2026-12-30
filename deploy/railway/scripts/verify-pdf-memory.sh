#!/usr/bin/env bash
# Smoke Chromium + optional invoice PDF path. Run on Railway: railway run -- bash deploy/railway/scripts/verify-pdf-memory.sh
set -euo pipefail

echo "Memory before:"
free -m || true

CHROMIUM="${SNAPPDF_CHROMIUM_PATH:-/usr/bin/chromium}"
if [[ ! -x "${CHROMIUM}" ]]; then
  CHROMIUM=/usr/bin/chromium-browser
fi

if [[ ! -x "${CHROMIUM}" ]]; then
  echo "Chromium not found" >&2
  exit 1
fi

export HOME=/tmp
"${CHROMIUM}" --headless --disable-gpu --no-sandbox --disable-dev-shm-usage \
  --print-to-pdf=/tmp/oday-pdf-smoke.pdf about:blank 2>/tmp/chromium.log || {
  cat /tmp/chromium.log
  exit 1
}

ls -la /tmp/oday-pdf-smoke.pdf
file /tmp/oday-pdf-smoke.pdf

echo "Memory after PDF:"
free -m || true

if [[ -f artisan ]]; then
  echo "PDF_GENERATOR=$(php -r "echo getenv('PDF_GENERATOR') ?: 'unset';")"
fi

echo "PDF smoke OK"