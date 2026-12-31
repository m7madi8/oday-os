# ODAY OS — isolated local QA audit (2026-12-31)

**Isolation guarantees:** No Railway/production API or MySQL. Local dev `ninja` on `127.0.0.1:3306` was not modified (migration count remained **328**). No Vercel deploy, no git push, no subscription changes.

**Disposable environment**

| Component | Value |
|-----------|--------|
| MySQL container | `oday-qa-audit-mysql` |
| Port | `127.0.0.1:3309` |
| Database | `oday_qa_audit` (synthetic fixtures via `MockAccountData` + seeds) |
| PHPUnit profile | `phpunit.qa-isolated.xml` (`ODAY_QA_AUDIT=1`, `APP_URL=http://127.0.0.1:8017`) |
| Runner | `deploy/local/run-qa-audit.ps1` |

Production hosts are blocked in the audit guard test (`QaAuditIsolationTest`). Credentials are local-only root on the disposable volume `oday_qa_audit_mysql`.

## Automated runs

| Suite | Result | Count |
|-------|--------|------:|
| PHPUnit `tests/Unit/Oday` + `tests/Feature/Oday` (`phpunit.qa-isolated.xml`) | **PASS** | 129 executed, **12 skipped** (opt-in), **461** assertions |
| Dashboard Vitest | **PASS** | 148 tests |
| Mobile Vitest | **PASS** | 9 tests |

Logs: `storage/exports/qa-audit/`.

### Skipped (opt-in) PHPUnit tests

Not executed in this audit profile (require extra flags / Snappdf / separate DB names):

- `RelB1InvoicePdfTest`, `RelB2SeedTest`, `RelD1RecoveryDrillTest`
- `Phase1bLiveIntegrationTest`, `Phase1cCompanyIsolationLiveTest`
- `MarketRatesApiTest` (2 tests needing live fixture wiring)

## Bugs found and fixed (this audit)

| Issue | Root cause | Fix |
|-------|------------|-----|
| Concurrent cheque clear missing worker | Legacy name blocked on some Windows hosts | Tracked `tests/artifacts/concurrent_cheque_clear_worker.php` + preflight in test |
| Worker HTTP 503 on Windows | Child PHP did not inherit PHPUnit DB env | Pass filtered `$_SERVER` + QA DB vars to `proc_open`; force DB_* in `phpunit.qa-isolated.xml` |
| `FinancialMysqlVerificationTest` second connection hard-coded `:3307` | Stale DSN | Use `config('database.connections.db-ninja-03')` |
| `ConcurrentChequeClearTest` hard-coded DB name/port | Blocked disposable DB | Assert port ≠ `3306` and database ≠ `ninja` |
| Schema load on Windows | MySQL CLI sandbox line + missing client | `deploy/local/mysql-shim/*.cmd` + filtered schema load in `run-qa-audit.ps1` |
| Full-suite concurrent failure | Reused cheque number left committed rows | Unique `CONCURRENT-CLEAR-{uniqid}` per run |

## Financial accuracy (automated)

Verified on `oday_qa_audit` via `FinancialMysqlVerificationTest`, `ChequeApiTest`, `PayrollApiTest`, `OfficeReportFiguresTest`:

- Decimal persistence: `10.10`, `1234.56`, `1.234` (ILS/USD/JOD) on payments and cheques
- No duplicate payment on second clear; rollback on forced payment save failure
- Office summary does not sum across currencies; JOD scale preserved in unit tests
- Concurrent dual HTTP clear → **one** payment (`ConcurrentChequeClearTest`)

## PDF & printing

| Check | Status |
|-------|--------|
| Invoice Ninja PDF pipeline (Snappdf / RTL / totals) | **MANUAL REQUIRED** (`ODAY_RELB1=1`) |
| Cheque print calibration validation | **PASS** (unit) |
| Windows A4 / print preview / virtual printer | **MANUAL REQUIRED** (no print jobs sent) |

## Security (automated)

- API secret, cron secret, backup auth, CORS policy, HTTPS requirement tests (unit)
- Cross-company isolation: cheques, documents, employees, dashboard items, office settings
- `POST /api/backup/restore` → blocked (`restore_disabled`)
- Scoped backup archives; unscoped download refused

## Performance & stability

| Check | Status |
|-------|--------|
| Load / soak / memory profiling | **MANUAL REQUIRED** (not run) |
| PHPUnit runtime (~3m41s for Oday suite) | Observed; no failures |

## Production acceptance acceptance matrix

| # | Area | Automated | Result | Notes |
|---|------|-----------|--------|-------|
| 1 | Authentication, sessions, roles | API PHPUnit | **PASS** | No browser logout / account switch |
| 2 | Clients & projects | Partial API fixtures | **MANUAL REQUIRED** | No dedicated project UI/API suite in Oday tests |
| 3 | Invoices, payments, expenses, cheques | API PHPUnit | **PASS** | UI flows not exercised |
| 4 | Employee management | API PHPUnit | **PASS** | |
| 5 | Office settings, currencies, taxes, FX | API + unit | **PASS** | Market rates API partially skipped |
| 6 | Financial calculations & reports | API + unit | **PASS** | CSV/report print UI not opened |
| 7 | Search, filter, sort, pagination, exports | — | **MANUAL REQUIRED** | |
| 8 | Create / edit / archive / delete workflows | Partial API | **MANUAL REQUIRED** | Full UI CRUD not driven |
| 9 | Documents upload / download | API isolation | **PARTIAL PASS** | Upload/download UI not run |
| 10 | PDF generation (Arabic RTL, totals) | Opt-in test | **MANUAL REQUIRED** | |
| 11 | Windows native print / A4 | Unit calibration only | **MANUAL REQUIRED** | |
| 12 | Android download / share / responsive | Mobile unit policy | **MANUAL REQUIRED** | No device/emulator session |
| 13 | Sync & concurrent operations | PHPUnit | **PASS** | Concurrent cheque clear |
| 14 | Backup create / encrypt / restore | PHPUnit | **PARTIAL PASS** | In-app restore disabled by design; full mysqldump drill separate from this run |
| 15 | Duplicates, validation, errors | API PHPUnit | **PASS** | Cheque validation paths |
| 16 | Unauthorized & cross-company | API PHPUnit | **PASS** | |
| 17 | Offline & safe UI updates | Dashboard unit | **MANUAL REQUIRED** | Electron/WebView not exercised |
| 18 | Performance & stability | — | **MANUAL REQUIRED** | |

**Legend:** **PASS** = executed successfully in this audit. **PARTIAL PASS** = some automated coverage; production acceptance incomplete. **MANUAL REQUIRED** = not executed; cannot be marked PASS.

## Remaining for production acceptance

- Browser E2E from Vercel UI → isolated API (or staging) for navigation, CRUD, exports, documents
- Packaged Electron session (login, print dialog cancel, IPC backup folder) on Windows
- Physical Android / iOS WebView shell on device
- `ODAY_RELB1=1` invoice PDF with Snappdf (space-free Chromium path on Windows)
- Live HTTPS reverse proxy (`REQUIRE_HTTPS` on real deployment)
- Operator mysqldump + `storage/app` restore drill on a clone (see `docs/deployment/RAILWAY_DRILL_REPORT_20261231.md`)
- Load testing and long-session memory checks

## Tear-down (optional)

```powershell
docker rm -f oday-qa-audit-mysql
docker volume rm oday_qa_audit_mysql
```