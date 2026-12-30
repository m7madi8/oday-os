# MySQL migration → Railway (private)

## Source files (local, gitignored)

Prefer latest export; baseline:

- `storage/exports/oci-migration/pre_oci_20261228_011023.sql`
- `storage/exports/oci-migration/storage-app_20261228_011023.tar.gz`

Re-export if data changed:

```powershell
.\deploy\oci\windows\export-local-database.ps1
```

## Rules

- **Keep the same `APP_KEY`** as the source `.env` in Railway variables.
- **No** `php artisan key:generate`, `migrate:fresh`, `db:seed`, or truncate.
- MySQL stays **private** on Railway private network.

## Import (recommended)

1. Deploy MySQL service; note it has **no** public URL by default.
2. Install [Railway CLI](https://docs.railway.com/guides/cli); `railway link`.
3. Import through CLI tunnel (no permanent public MySQL):

```bash
railway connect MySQL < storage/exports/oci-migration/pre_oci_YYYYMMDD.sql
```

4. Set app `DB_*` from Railway MySQL references (see [`env.template`](env.template)).
5. Set `ODAY_RUN_MIGRATIONS_ON_BOOT=true` once → deploy → `php artisan migrate --force` applies pending migrations only.
6. Set `ODAY_RUN_MIGRATIONS_ON_BOOT=false` after success.

## Temporary external DB access (emergency only)

If CLI import fails:

1. Railway MySQL service → **Networking** → enable **TCP Proxy** temporarily.
2. Use strong password, import from your IP only, complete import.
3. **Disable TCP Proxy immediately** after `migrate:status` and row-count checks pass.
4. Record action in your runbook.

## Verification

```bash
railway run --service oday-os-api php artisan migrate:status
curl -fsS "https://<app>.up.railway.app/api/oday/mobile/health"
```

Compare table counts / sample invoice totals against local before cutover ([`scripts/verify-db-integrity.sql`](scripts/verify-db-integrity.sql)).