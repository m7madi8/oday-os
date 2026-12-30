# ODAY OS on Railway (primary)

Oracle scripts remain in [`../oci/README.md`](../oci/README.md) as fallback.

## Architecture

- **MySQL** service (private network only).
- **App** service from [`Dockerfile`](Dockerfile): Nginx + PHP-FPM + **one** `php artisan schedule:work` process (1-minute scheduler). **Do not** add Railway cron for `schedule:run` (5-minute minimum would miss jobs).
- **Volume** on app: mount `/var/www/html/storage` (entire tree so `app/`, `framework/`, `logs/` persist).

## Trial (~1 GB RAM / service)

- PHP-FPM: max **6** children, **256M** memory limit ([`php/99-oday.ini`](php/99-oday.ini)).
- After deploy, run [`scripts/verify-pdf-memory.sh`](scripts/verify-pdf-memory.sh) on the container.
- Watch **Workspace → Usage** during the demo ([`scripts/usage-checklist.md`](scripts/usage-checklist.md)).

## Deploy (when you have Railway access)

1. New project → add **MySQL** (no public networking).
2. Add **GitHub** service → repo root → Railway reads [`railway.toml`](railway.toml).
3. Attach **volume** → mount path `/var/www/html/storage`.
4. Set variables from [`env.template`](env.template) — paste **`APP_KEY` from local `.env`** (never `key:generate` when migrating).
5. **Generate domain** for app only.
6. Import DB: follow [`DATABASE_MIGRATION.md`](DATABASE_MIGRATION.md).
7. Restore files: [`import-storage.sh`](import-storage.sh).
8. Smoke: [`smoke-test.sh`](smoke-test.sh) with your `*.up.railway.app` URL.

**Do not** upgrade to Hobby until client approval.

## CORS and secrets

- Set `ODAY_CORS_ORIGINS` to Vercel URL(s) only; Electron uses `oday://` pattern when `ODAY_CORS_ALLOW_ODAY_SCHEME=true`.
- `ODAY_DASHBOARD_TOKEN` is **server-only** — never `VITE_*` or frontend bundles.
- User auth remains `X-API-TOKEN` after `/api/oday/mobile/login`.

## Local validation before push

```powershell
php -d memory_limit=512M artisan test tests/Unit/Oday/OdayCorsPolicyTest.php
cd dashboard; npm test
powershell -File deploy/railway/scripts/validate-repo.ps1
```

## Backups

[`operator-backup.md`](operator-backup.md) — `mysqldump` via `railway connect` + storage tarball off-platform.