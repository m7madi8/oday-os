# Railway production backup — local DR drill (2026-12-31)

Isolated exercise on the operator workstation. **No Railway CLI, SSH, or production MySQL connections were used.** The existing local dev database on `127.0.0.1:3306` (`oday-system-mysql-1`, `ninja`, 328 migrations) was not imported or modified. **Production migration scripts were not replayed.**

## Source artifacts (SHA-256 verified before drill)

| File | Bytes | SHA-256 |
|------|------:|---------|
| `storage/exports/railway-backups/production-20261231.sql` | 256,712 | `8332c5db8a7d67cb837859aeb71fda06f87c01a0e9835da869a8fb553f96770` |
| `storage/exports/railway-backups/storage-20261231.tar.gz` | 29,163 | `fd0d66fdd089a530d956cf7828c4096ee3d92336db14f74865facc358788342c` |

Dump header: MySQL 9.7.4 logical export of schema `railway` (imported into a separate drill schema below). No `APP_KEY` or `BACKUP_ENCRYPTION_KEY` strings in the SQL file.

## Disposable MySQL

| Setting | Value |
|---------|--------|
| Container | `oday-railway-drill-mysql` |
| Image | `mysql:8.0` |
| Port | `127.0.0.1:3308` → container 3306 |
| Volume | `oday_railway_drill_mysql` (ephemeral drill only) |
| Database | `railway_dr_recovery` |

Import: stdin pipe from `production-20261231.sql` → **exit 0**, no SQL errors.

## Database integrity

| Check | Result |
|-------|--------|
| Base tables | **91** |
| `migrations` rows | **330** |
| Latest migration (by `id`) | `2026_11_22_180000_create_oday_dashboard_items_table` |
| `CHECK TABLE` invoices / payments / documents / migrations | **OK** (all four) |
| `companies` | 1 |
| `users` | 2 |
| `clients` / `invoices` / `payments` / `documents` | 0 each |
| `oday_cheques` | 0 |

Interpretation: production data snapshot is a **fresh/small tenant** (schema + users + settings) with no operational AR rows yet. Schema and migration history restored cleanly into MySQL 8.0.

## Storage restore

Extracted to `storage/exports/railway-backups/drill-20261231-storage/` (gitignored).

| Check | Result |
|-------|--------|
| Tar entries (files, excluding dir markers) | **43** |
| Extracted file count | **43** (match) |
| Total extracted bytes | **676,384** |
| `storage/app/oday/dashboard.json` | present (1,108 bytes) |
| Active company `company_key` from DB | **no** matching `storage/app/{company_key}/` directory in tarball |

The tarball contains many legacy/historical `storage/app/*` company folders and HTML backup snippets, but **not** the current company disk prefix from the restored `companies` row. For a full DR cutover you must align **DB backup time** with **storage/app** backup time, or accept missing per-company paths until a fresh storage sync.

Document SHA256 cross-check against `documents` table: **skipped** (zero document rows).

## Encrypted off-platform wrap

Prepared under `storage/exports/railway-backups/encrypted-20261231/` (gitignored):

- `production-20261231.sql.enc`, `storage-20261231.tar.gz.enc` — OpenSSL AES-256-CBC + PBKDF2 via `alpine/openssl`
- `.backup-wrap.key` — 32-byte operator key file (local only; store separately from ciphertext)
- `README.txt` — decrypt recipe and plaintext hashes **without** secrets

Decrypt round-trip on SQL ciphertext matched plaintext SHA-256.

## Tear-down (when finished inspecting)

```powershell
docker rm -f oday-railway-drill-mysql
docker volume rm oday_railway_drill_mysql
Remove-Item -Recurse -Force storage/exports/railway-backups/drill-20261231-storage
```

Leave plaintext backups and encrypted wrap in `storage/exports/` per operator policy. Do not commit `storage/exports/` (`.gitignore`).

## Outcome

| Area | Status |
|------|--------|
| SQL import into isolated DB | **PASS** |
| Table / migration checks | **PASS** |
| Storage archive completeness | **PASS** (43/43 files) |
| DB ↔ storage alignment for active company | **GAP** — company key dir missing in tarball |
| Local dev DB preserved | **PASS** |
| Production untouched | **PASS** |
| Encrypted storage prepared | **PASS** |