# ODAY OS — production readiness final (2026-12-31, blockers pass)

**Safety honored:** no production DB writes, no `ninja@3306` mutation, no git push/deploy, no Railway IaC apply or plan upgrades.

---

## 1. Smart backup (completed)

| Requirement | Status |
|-------------|--------|
| Historical archives on approved **Windows** folder, not Railway | **Done** — `BackupServerStagingPolicy`, `windows_primary_history`, purge server copy after desktop sync / drive-only success; tiered retention drops server artifacts for kept tiers when local sync succeeded |
| Bounded temporary server storage + auto cleanup | **Done** — `server_staging_max_pending` (3), `server_staging_ttl_hours` (6) |
| Windows off → no historical pile-up on Railway | **Done** — cap + TTL purge; `missed_offline` status |
| Report missed recovery points + catch-up when online | **Done** — `missed_recovery_points` JSON, `change-state` API fields, Electron `BackupPanel` banner |
| Backend mutation detection (delete/import/attach) | **Done** — Eloquent observers + `CompanyBackupMutationRecorder`; CSV/company import hooks; document fingerprint uses `withTrashed()` |
| Local retention cannot delete unrelated files | **Pass** — `BackupRetentionLocalSafetyTest` |
| Full DB backup restricted to operators | **Pass** — no `mysqldump` in app archives; `POST /api/backup/restore` disabled; superuser middleware on destructive backup routes; `OperatorDatabaseAccessTest` |

Migration: `2026_12_31_220000_oday_backup_server_staging.php`.

---

## 2. Disaster recovery (real restore — not archive decrypt)

**Executed** on isolated Docker MySQL `127.0.0.1:3308`, database `railway_dr_recovery`:

| Step | Result |
|------|--------|
| Import `production-20261231.sql` (SHA-256 verified) | **OK** — 91 tables |
| `migrations` rows | **330** |
| `CHECK TABLE` invoices / payments / documents / migrations | **OK** |
| Financial sums (invoices / payments) | **0** (empty AR in snapshot) |
| Extract `storage-20261231.tar.gz` | **43** files |
| Active `company_key` folder in tarball | **Still misaligned** with DB row (known DR gap — align backup timestamps for cutover) |

Automation: `deploy/local/run-railway-full-restore.ps1` + opt-in `RailwayFullRestoreDrillTest` (`ODAY_RAILWAY_DRILL=1`).

**Not claimed:** production `BACKUP_ENCRYPTION_KEY` round-trip on live operator ciphertext (separate from mysqldump restore).

---

## 3. Automated QA (isolated `127.0.0.1:3309`)

| Suite | Result |
|-------|--------|
| PHPUnit `phpunit.qa-isolated.xml` | **157 tests, 147 executed pass, 10 skipped, 560 assertions — OK** |
| REL-B1 Arabic RTL invoice PDF (`ODAY_RELB1=1`, Chrome/Snappdf) | **Pass** (30 assertions) — opt-in, not in default suite |
| Logout / export / attachments | **Pass** — `QaAuthExportAttachmentTest` |
| Performance / memory (fingerprint budget) | **Pass** — `BackupFingerprintPerformanceTest` |
| Concurrent financial clear | **Pass** — worker `tests/artifacts/concurrent_cheque_clear_worker.php` |
| Dashboard Vitest | **148/148** |
| Mobile shell Vitest | **9/9** |

**Still skipped (not marked pass):** Phase 1B/1C live, REL-B2 seed, REL-D1 seed/verify, 2× market-rates mobile (403 without mobile bearer), `OfficeReportAggregation` if no sqlite.

**Still manual:** A4 print layout / Electron native print dialog, physical Android install + share sheet, browser soak/memory on device, code-signed Windows installer (built unsigned).

---

## 4. Release preparation

| Artifact | Result |
|----------|--------|
| Canonical UI | **Vercel** URL unchanged in Vite/Electron build (`ODAY_CANONICAL_UI_URL`) |
| Windows installer | **Built** — `dashboard/release/ODAY-OS-Setup.exe` (~81.8 MB, Smart Backup UI + background sync) |
| Android | **No native shell diff this pass** — Vitest green; EAS binary build **not run** (run locally when publishing) |
| Railway IaC | **Prepared** — `docs/deployment/RAILWAY_IAC_MIGRATION_PLAN.md`, `.railway/README.md`; **not applied** |

---

## 5. Resource estimates (Railway)

- Smart backup: short-lived artifacts under `storage/app/oday/backups/{companyId}`; desktop-primary mode purges server files after sync.
- Scheduler unchanged (15m cron); staging TTL prevents multi-day disk growth when PCs stay offline.

---

## 6. Verdict

**CONDITIONAL GO** for staged cutover — automated regression green, real mysqldump DR drill successful on clone, Windows installer produced.

**NO-GO for final production sign-off** until: aligned DB+storage backup window, manual print/PDF on paper, signed installer if required, Android EAS build on device, and operator mysqldump schedule on production clone.

Re-run: `deploy/local/run-qa-audit.ps1` · DR: `deploy/local/run-railway-full-restore.ps1`