# ODAY OS — deployment & rollback (approval required)

**Do not push, deploy, or run production migration scripts until explicit approval.**

## Release artifacts (this cut)

| Component | Version | Artifact |
|-----------|---------|----------|
| Web UI (Vercel) | build via `ui-deploy.json` | `https://oday-os-two.vercel.app` |
| API (Railway) | Laravel + migrations `2026_12_31_*` | Docker `deploy/railway/Dockerfile` |
| Windows | **1.0.7** | `dashboard/release/ODAY-OS-Setup.exe` (unsigned) |
| Android | **1.2.0** (versionCode **4**) | `ODAY-OS-1.2.0-vc4-production.apk` |

Download metadata: `dashboard/public/releases-fallback.json` → `/api/releases` on Vercel.

---

## Deploy sequence (after approval)

### 1. Preconditions

- [ ] Operator backup: Railway `mysqldump` + `storage/app` tarball ([`operator-backup.md`](../../deploy/railway/operator-backup.md))
- [ ] DR drill log current ([`run-railway-full-restore.ps1`](../../deploy/local/run-railway-full-restore.ps1))
- [ ] QA log: `storage/exports/qa-audit/phpunit-oday.log`

### 2. Database (Railway private MySQL)

1. Set `ODAY_RUN_MIGRATIONS_ON_BOOT=true` on **oday-os** (one deploy) **or** `railway ssh` → `php artisan migrate --force`
2. Pending migrations include:
   - `2026_12_31_120000_oday_smart_backup`
   - `2026_12_31_220000_oday_backup_server_staging`
3. `php artisan migrate:status` — all **Ran**
4. Set `ODAY_RUN_MIGRATIONS_ON_BOOT=false`

### 3. API application (Railway)

1. `git push` approved commit → Railway builds from `railway.toml` / Dockerfile
2. Health: `GET https://oday-os-production.up.railway.app/api/oday/mobile/health`
3. Smoke: [`deploy/railway/smoke-test.sh`](../../deploy/railway/smoke-test.sh)

### 4. Web UI (Vercel)

1. Deploy `dashboard` production (canonical UI)
2. Confirm `GET https://oday-os-two.vercel.app/ui-deploy.json` buildId changed
3. Download page: `/download` shows 1.0.7 / 1.2.0

### 5. Windows

1. Upload `ODAY-OS-Setup.exe` + `latest.yml` to GitHub Release **v1.0.7** (prerelease ok)
2. Update `releases-fallback.json` URLs if not using GitHub API token on Vercel

### 6. Android

1. Upload `ODAY-OS-1.2.0-vc4-production.apk` to GitHub Release **v1.2.0** with body `"versionCode": 4`
2. Installed 1.1.0 (vc3) users: in-app banner → user taps **تحديث** → system installer
3. Run [`verify-apk-signing.ps1`](../../deploy/local/verify-apk-signing.ps1) before shipping

### 7. Railway IaC (optional, separate approval)

- Preview: `railway config migrate` (read-only)
- Author: `railway config migrate --apply` → review `.railway/railway.ts`
- Cutover: `railway config migrate cutover` only after staged deploy validated ([`RAILWAY_IAC_MIGRATION_PLAN.md`](./RAILWAY_IAC_MIGRATION_PLAN.md))

---

## Rollback sequence

| Layer | Rollback |
|-------|----------|
| **Vercel UI** | Redeploy previous production deployment in Vercel dashboard |
| **Railway app** | Redeploy previous Railway deployment; **do not** run `migrate:rollback` on production without DBA review |
| **Smart backup migrations** | New columns are additive; rollback migration optional only on clone |
| **Windows** | Users keep previous installer; publish `latest.yml` pointing to prior EXE |
| **Android** | Ship previous APK asset; users on vc4 stay until they accept older only if versionCode decreases (avoid) |
| **Data** | Restore operator backup to **clone** first; production restore only in declared incident |

---

## Blockers (genuine)

- Unsigned Windows installer (no purchased cert)
- GitHub Release assets must be uploaded manually after push approval
- Production migration scripts (`run-production-migration.ps1`) remain **local-only** until cutover approval
- DB/storage backup time alignment for full company `storage/app/{company_key}` DR (see DR report)