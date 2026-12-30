#!/usr/bin/env bash
# ODAY OS — first-boot provisioning for Ubuntu 24.04 ARM64 (OCI A1).
set -euo pipefail

ODAY_APP_ROOT="${ODAY_APP_ROOT:-/var/www/oday-os}"
ODAY_DEPLOY_USER="${ODAY_DEPLOY_USER:-deploy}"
PHP_VERSION="${PHP_VERSION:-8.3}"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root: sudo bash $0" >&2
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

apt-get update -y
apt-get upgrade -y
apt-get install -y \
  nginx \
  "php${PHP_VERSION}-fpm" "php${PHP_VERSION}-cli" "php${PHP_VERSION}-mysql" \
  "php${PHP_VERSION}-xml" "php${PHP_VERSION}-mbstring" "php${PHP_VERSION}-bcmath" \
  "php${PHP_VERSION}-curl" "php${PHP_VERSION}-zip" "php${PHP_VERSION}-gd" \
  "php${PHP_VERSION}-intl" "php${PHP_VERSION}-readline" \
  mysql-server \
  chromium-browser \
  unzip git curl ufw fail2ban certbot python3-certbot-nginx \
  logrotate

if ! id -u "${ODAY_DEPLOY_USER}" >/dev/null 2>&1; then
  useradd -m -s /bin/bash -G www-data "${ODAY_DEPLOY_USER}"
  mkdir -p "/home/${ODAY_DEPLOY_USER}/.ssh"
  chmod 700 "/home/${ODAY_DEPLOY_USER}/.ssh"
  if [[ -f /root/.ssh/authorized_keys ]]; then
    cp /root/.ssh/authorized_keys "/home/${ODAY_DEPLOY_USER}/.ssh/"
    chown -R "${ODAY_DEPLOY_USER}:${ODAY_DEPLOY_USER}" "/home/${ODAY_DEPLOY_USER}/.ssh"
    chmod 600 "/home/${ODAY_DEPLOY_USER}/.ssh/authorized_keys"
  fi
  echo "${ODAY_DEPLOY_USER} ALL=(ALL) NOPASSWD:ALL" > "/etc/sudoers.d/${ODAY_DEPLOY_USER}"
  chmod 440 "/etc/sudoers.d/${ODAY_DEPLOY_USER}"
fi

# MySQL: localhost only
if [[ -f /etc/mysql/mysql.conf.d/mysqld.cnf ]]; then
  sed -i 's/^bind-address.*/bind-address\t\t= 127.0.0.1/' /etc/mysql/mysql.conf.d/mysqld.cnf || true
fi
systemctl enable --now mysql

# Composer
if ! command -v composer >/dev/null 2>&1; then
  curl -sS https://getcomposer.org/installer | php -- --install-dir=/usr/local/bin --filename=composer
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

install -d -m 0755 "${ODAY_APP_ROOT}"
if [[ ! -f "${ODAY_APP_ROOT}/artisan" ]]; then
  echo "Clone the app into ${ODAY_APP_ROOT} first, then re-run." >&2
  exit 1
fi

chown -R "${ODAY_DEPLOY_USER}:www-data" "${ODAY_APP_ROOT}"
chmod -R g+w "${ODAY_APP_ROOT}/storage" "${ODAY_APP_ROOT}/bootstrap/cache" 2>/dev/null || true

cp "${SCRIPT_DIR}/nginx/oday-os.conf" /etc/nginx/sites-available/oday-os
ln -sf /etc/nginx/sites-available/oday-os /etc/nginx/sites-enabled/oday-os
rm -f /etc/nginx/sites-enabled/default

cp "${SCRIPT_DIR}/php/oday-os-fpm.conf" "/etc/php/${PHP_VERSION}/fpm/pool.d/oday-os.conf"
# Drop default www pool if unused
if [[ -f "/etc/php/${PHP_VERSION}/fpm/pool.d/www.conf" ]]; then
  mv "/etc/php/${PHP_VERSION}/fpm/pool.d/www.conf" "/etc/php/${PHP_VERSION}/fpm/pool.d/www.conf.disabled" || true
fi

nginx -t
systemctl enable --now "php${PHP_VERSION}-fpm" nginx

bash "${SCRIPT_DIR}/ufw-setup.sh"

dpkg-reconfigure -plow unattended-upgrades || true

install -m 644 "${SCRIPT_DIR}/cron/oday-deploy" /etc/cron.d/oday-os
systemctl restart cron || true

echo ""
echo "Bootstrap complete."
echo "Next:"
echo "  1) Configure .env from deploy/oci/env.production.template"
echo "  2) sudo -u ${ODAY_DEPLOY_USER} bash ${SCRIPT_DIR}/app-install.sh"
echo "  3) ODAY_API_HOST=<ip-dashes>.sslip.io sudo bash ${SCRIPT_DIR}/configure-tls.sh"
echo "  4) Import database: deploy/oci/import-database.sh"