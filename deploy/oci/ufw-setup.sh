#!/usr/bin/env bash
set -euo pipefail

ADMIN_CIDR="${ODAY_ADMIN_SSH_CIDR:-}"

ufw --force reset
ufw default deny incoming
ufw default allow outgoing

if [[ -n "${ADMIN_CIDR}" ]]; then
  ufw allow from "${ADMIN_CIDR}" to any port 22 proto tcp comment 'SSH admin'
else
  echo "WARNING: ODAY_ADMIN_SSH_CIDR not set — allowing SSH from anywhere (set CIDR and re-run)." >&2
  ufw allow 22/tcp comment 'SSH'
fi

ufw allow 80/tcp comment 'HTTP ACME'
ufw allow 443/tcp comment 'HTTPS'
ufw --force enable
ufw status verbose