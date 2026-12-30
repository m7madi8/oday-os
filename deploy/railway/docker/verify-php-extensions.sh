#!/usr/bin/env bash
# Verify Composer platform requirements match loaded PHP extensions (run in CI or container).
set -euo pipefail
cd /var/www/html
php -m | sort
composer check-platform-reqs --no-dev --no-interaction
echo "Platform requirements OK."