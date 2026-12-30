# ODAY OS — Oracle Cloud (Ubuntu ARM64) deployment

Single-VM stack: Nginx + PHP 8.3-FPM + MySQL 8 (localhost) + Chromium (`snappdf`). Matches the production readiness plan for **VM.Standard.A1.Flex** (2 OCPU / 12 GB, Always Free).

## Prerequisites (Oracle Console — you)

1. Home region VCN with public subnet, security list: **22** (your IP), **80**, **443** — not 3306.
2. Ubuntu 24.04 **aarch64** instance, 2 OCPU / 12 GB, ~100 GB boot volume, SSH key.
3. Note the **public IP**.

## Quick path (on the new server as root)

```bash
curl -fsSL https://raw.githubusercontent.com/m7madi8/oday-os/main/deploy/oci/bootstrap.sh -o /tmp/oday-bootstrap.sh
# Prefer cloning the repo and running local copy:
git clone https://github.com/m7madi8/oday-os.git /var/www/oday-os
bash /var/www/oday-os/deploy/oci/bootstrap.sh
```

Or copy `deploy/oci` via `scp` and run `bootstrap.sh` from the clone.

## TLS and public IP

Let's Encrypt does not issue certs for bare IPs. Use **sslip.io**:

- IP `203.0.113.10` → hostname `203-0-113-10.sslip.io`
- Set `ODAY_API_HOST=203-0-113-10.sslip.io` when running `configure-tls.sh`.

## Environment

1. Copy `deploy/oci/env.production.template` → `/var/www/oday-os/.env`
2. Set `APP_KEY` from your **local** `.env` when migrating the existing `ninja` database (required for encrypted data).
3. Fill secrets: `BACKUP_ENCRYPTION_KEY`, `CRON_SECRET`, `ODAY_DASHBOARD_TOKEN`, `UPDATE_SECRET`, `DB_PASSWORD`.
4. Run `bash deploy/oci/laravel-optimize.sh`

## Database migration (existing local `ninja`)

**On Windows (source):**

```powershell
.\deploy\oci\windows\export-local-database.ps1
```

**On OCI (after import directory is uploaded):**

```bash
sudo bash deploy/oci/import-database.sh /path/to/pre_oci_dump.sql
sudo bash deploy/oci/rsync-storage-app.sh /path/to/storage-app.tar.gz
cd /var/www/oday-os && sudo -u deploy php artisan migrate --force
```

## Vercel

Set `VITE_ODAY_API_URL=https://<ODAY_API_HOST>` in the Vercel project (root directory: `dashboard`). See `dashboard/vercel.json`.

## Operator backups

```bash
sudo bash deploy/oci/operator-backup.sh
```

Cron: install `deploy/oci/cron/oday-deploy` into `/etc/cron.d/oday-os`.

## Smoke test

```bash
bash deploy/oci/smoke-test.sh "https://203-0-113-10.sslip.io"
```

## Resize (Pay As You Go, after approval)

OCI Console → Instance → Edit shape → 4 OCPU / 16 GB → save (reboot). No redeploy or DB migration required.