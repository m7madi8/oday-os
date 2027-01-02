# ODAY OS — Final stabilization implementation and acceptance report

Date: 2027-01-02  
Branch: `stabilize/production-integrity-20270102`  
HEAD at report time: `41502cdb97165f2efd23b6b57b0df908dab81349`  
Base: `2c9ccf7ab8c03e36d92be886c30bc1cff305dcc7`

This report reviews the 28-section stabilization assignment against the current working tree. Passing PHPUnit is not treated as proof that every requirement is complete.

Nothing in this pass was pushed, deployed, published, migrated on Railway, or applied as IaC. Production records were not mutated.

Engineering handover note: the stabilization branch was prepared for an independent reviewer, but it was **not** pushed. Vercel Git deployments are enabled, Ignored Build Step is Automatic, and this branch changes `dashboard/`. A branch push would create a Vercel Preview deployment. That is an unwanted Vercel deployment for this handover, so the push was stopped.

## Verdict

**NOT READY**

Local code on this branch contains implemented and locally tested corrections. Production is still running an older Railway backend. Several device, print, restore, and cross-device timing checks were not executed. Remaining financial and security limitations are listed below and are not hidden by test counts.

Differentiated status:

| Layer | Status |
|---|---|
| Implemented on the stabilization branch | Partial to substantial; remaining gaps listed |
| Tested locally | Yes, with 12 skipped PHPUnit tests |
| Verified on actual production | Health, Vercel build ID, download metadata, unauthenticated 403 on existing protected routes, missing new APIs |
| Verified on real devices | No |
| Awaiting deployment | Yes |
| Manual verification required | Windows backup folder, printer, Apple PWA, Android share, installed native clients |
| Externally blocked | Production deploy, production migration, release publication, IaC cutover |

---

## A. Executive summary

The historical defects around dead-debt whole-list overwrite, stale dashboard replay, JSON fallback, mixed-currency project profit, shared session tokens, polling stop-on-error, Windows backup boundaries, and mixed release tags were reproduced from source and production probes. Most of those defects are corrected on this branch and covered by isolated tests.

This review also found remaining P0 gaps that were still present after the first stabilization pass. Those remaining gaps were then corrected locally:

- Management actions could omit `expected_updated_at`.
- Create-only permissions could archive, delete, or cancel.
- Invoice edit could replace a multi-line or paid invoice with one amount line.
- Expense create retries had no `Idempotency-Key`.
- Expense and invoice screens loaded only the first page.
- Railway `test-local` still tried to validate a Windows folder on the API host.
- Electron background retention could delete intradaily backups that were still inside the 48-hour window.

Production remains **NOT READY** because Railway is still `90cd46b`, Vercel is still `2c9ccf7`, record management is still 404, and the new APIs/migrations are not live.

---

## B. Baseline Git and deployment SHA comparison

| Surface | Observed value | Evidence |
|---|---|---|
| Local branch | `stabilize/production-integrity-20270102` | `git branch --show-current` |
| Local HEAD commit | `41502cdb97165f2efd23b6b57b0df908dab81349` | `git rev-parse HEAD` |
| GitHub / local `main` | `2c9ccf7ab8c03e36d92be886c30bc1cff305dcc7` | `git rev-parse main` |
| Historical audit commit | `2c9ccf7` | assignment baseline |
| Vercel production UI | `2c9ccf7ab8c03e36d92be886c30bc1cff305dcc7` | `oday-ui-build-id` |
| Railway active deployment | `90cd46b484a47e5cb0db22478f5022d2754c0a45` | `railway deployment list --json`, id `f38c22c9-6b9b-4d0a-a686-61db409a607f` |
| Railway health | HTTP 200, `database: ok` | `GET /api/oday/mobile/health` |
| Railway volume | `oday-os-volume` 59 MB / 500 MB | `railway status` |
| Railway plan metadata | `trial` | deployment meta; no billing change attempted |
| Download center | Windows 1.2.0 / Android 1.2.0 vc4 from tag `v1.2.0` | `GET https://oday-os-two.vercel.app/api/releases` |
| Windows updater metadata | `latest.yml` version 1.2.0, Setup.exe 85,795,944 bytes | GitHub release asset |
| Management inspect | HTTP 404 | unauthenticated POST |
| New APIs `/revision`, `/dead-debts`, `/projects/{id}/profit` | HTTP 200 HTML shell, not JSON | production probe |

`90cd46b` is an ancestor of `2c9ccf7`. Record management landed in `573c1e3`, after the active Railway SHA. That is the cause of the production 404.

Production `php artisan migrate:status` was not queried. That requires authorized production shell access and was not executed.

---

## C. Git status, changed files, commits, migrations

### Working tree at report time

Unrelated pre-existing dirty files were left untouched and were not committed:

- `.railway/README.md`, `.railway/railway.ts`
- `deploy/local/verify-apk-signing.ps1`
- `deploy/railway/operator-backup.md`
- `docs/deployment/OFFICE_ENHANCEMENTS_RELEASE_20270101.md`
- `docs/deployment/RELEASE_DEPLOY_ROLLBACK_20261231.md`
- `package.json` (`railway` CLI added as a local dependency)
- untracked health dumps, production backup/migration helper scripts, and older untracked docs

During handover verification, the previously local deletions of `deploy/qa/concurrent_cheque_clear_worker.php` and `tests/Unit/Oday/BackupServerStagingTest.php` were restored from Git. Those files are committed on this branch. `ConcurrentChequeClearTest` passed against the committed worker without `ODAY_CONCURRENT_WORKER`. `BackupServerStagingTest` passed on isolated QA MySQL.

The remaining P0 fixes from this review are committed as `00234e0`. This report is committed as `b37dad5`.

### Commits already on the branch

1. `279f44b` fix(api): make office writes, sessions, and financial retries concurrency-safe
2. `763f101` fix(dashboard): stop stale overwrites and keep finance views in sync
3. `7591c8b` fix(backup): keep local backup writes and retention on Windows only
4. `2447d0e` fix(releases): separate Windows publishing from Android tags
5. `3e62b1a` test(docs): record stabilization evidence and remaining production blockers
6. `0e5168e` docs(audit): list stabilization commit hashes in the acceptance report
7. `00234e0` fix(integrity): close remaining management, invoice, expense, and Windows backup gaps
8. `b37dad5` docs(audit): record final stabilization acceptance evidence and remaining blockers
9. `822ef7b` docs(audit): correct the final report HEAD and commit list
10. `41502cd` docs(audit): record handover QA restore and the Vercel preview-deploy push blocker

### New migration

`database/migrations/2027_01_02_120000_create_oday_request_idempotency_table.php`

Purpose: additive table `oday_request_idempotency` with unique `(company_id, user_id, idempotency_key)` so retried POST/PUT/PATCH requests can replay the original 2xx response.

Applied only to isolated QA database `oday_qa_audit` on `127.0.0.1:3309`. Not applied to production.

If this table is absent, `OdayIdempotency` currently skips itself. After the new backend is deployed, the migration must be applied once or retries will not be protected.

Also required on Railway if not already applied from later Git commits after `90cd46b`: management audit tables and any other pending additive migrations from `573c1e3` onward.

---

## D. Requirement-by-requirement review

Statuses: PASS / FAIL / BLOCKED / MANUAL REQUIRED / N/A.

### 01. Project context — PASS locally, FAIL on production topology until deploy

The repository still uses one Railway MySQL source of truth and one Vercel UI. Clients were not given independent financial databases. Production frontend and backend SHAs currently diverge.

### 02. Non-negotiable execution rules — PASS for this pass

No production migrate, truncate, volume delete, secret dump, push, or deploy was performed. Isolated QA MySQL was used. Unrelated dirty files were not staged.

### 03. Baseline audit and evidence — PASS for inspection, BLOCKED for production migrate status

Historical issues were rechecked against current code and live production. Several previously reported defects were still present and were fixed on this branch. Production migrate status remains unqueried.

### 04. Financial data integrity and concurrency — local PARTIAL, production FAIL

**Original root cause:** dashboard/office writes used last-write-wins; financial creates could be retried without a stable key; cheque clearing needed row locks.

**Implemented:**

- Dead-debt record API with revision checks.
- Dashboard/office `expected_updated_at`.
- Idempotency middleware for requests that send `Idempotency-Key`.
- Cheque clear reuses `oday-cheque-{id}`.
- Expense create now sends a stable per-submit key.
- Management actions now require `expected_updated_at`.

**Remaining limitations:**

- Invoice Ninja `PUT /api/v1/invoices/{id}`, client, project, payment, and expense updates still have no server-side optimistic version check.
- Idempotency protects only requests that send a key. A client that omits the header can still create a second intentional or accidental record.
- Payroll duplicate pay without a key still returns 422; retry safety depends on the key.
- Two-device live concurrency was not executed.

**Tests:** `DeadDebtConcurrencyTest`, `ConcurrentChequeClearTest`, `ExpenseIdempotencyTest`, `PayrollApiTest`, `FinancialMysqlVerificationTest`.  
**Status:** local automated PASS for covered paths; production FAIL because the backend is old; remaining update-path concurrency is FAIL until version checks exist on those endpoints.

### 05. Dead debts, office notes, shared settings — local PASS, production FAIL

**Original root cause:** whole-list `dead-debts-v1` PUT; stale client rebased rejected payload onto server timestamp; missing MySQL table fell back to shared JSON.

**Changed files:** `DeadDebtLedger.php`, `MobileDeadDebtController.php`, `OdayDashboardController.php`, `OdayDashboardStore.php`, `deadDebtStorage.js`, `DeadDebts.jsx`, `storage.js`, `QuickNotes.jsx`, `officeSettings.js`, `MobileOfficeSettingsController.php`.

**Tests:** concurrent independent creates preserved; stale revision rejected; whole-list PUT 409 `use_record_api`; office settings isolation; omitted `expected_updated_at` 409.

**Remaining:** production still serves the old whole-list backend. Dead debts remain a JSON document mutated under a row lock, not a dedicated table. That is safe for concurrency if the lock holds, but it is not a normalized ledger.

**Status:** local PASS; production FAIL / awaiting deploy.

### 06. Accounting and reporting accuracy — local PARTIAL, production FAIL

**Original root cause:** project profit used a limited client list and mixed currencies.

**Implemented:** backend `ProjectProfitService` aggregates the complete project dataset by `currency_id` with `bcadd`/`bcsub`. Reports use `OdayOfficeReportService`, which does not add currencies together. Expense and invoice list screens now page through all results before client-side filtering.

**Remaining limitations:**

- `ProjectProfitService::decimal()` still converts values through `float` before formatting to 2 decimals.
- No live mixed-currency production reconciliation was run.
- Client/project pickers still request capped pages (`per_page` 100–300) for selectors, not for office report totals.
- `pdo_sqlite` is missing, so `OfficeReportAggregationTest` did not execute.

**Tests:** Vitest mixed-currency helper; `FinancialMysqlVerificationTest` office summary keeps currencies apart; `OfficeReportFiguresTest`.  
**Status:** local PASS for report service and profit API shape; large-dataset production reconciliation BLOCKED; sqlite aggregation tests BLOCKED.

### 07. Administrator CRUD and financial reversals — local PARTIAL, production FAIL

**Original production cause:** Railway `90cd46b` predates management routes.

**Local evidence:** `RecordManagementApiTest` covers client archive/restore, blocked delete with dependents, unused delete + audit, invoice cancel, payment cancel, cheque cancel without orphan payment, payroll cancel, foreign-company 404, stale stamp 409, required stamp 422, create-only 403.

**Invoice edit:** the dashboard now loads the invoice, refuses multi-line replacement, refuses paid/partial edits, and preserves the existing line-item fields.

**Remaining:**

- Invoice Ninja update endpoints can still be called directly without the dashboard guard.
- Production management inspect/act/audits remain 404.
- Alternative Invoice Ninja delete/update routes were not exhaustively re-audited endpoint by endpoint in this pass.

**Status:** local PASS for management contract after the remaining fixes; production FAIL.

### 08. Authentication and authorization — local PARTIAL, production PARTIAL

**Original root cause:** mobile login reused the company system token; logout only cleared local storage.

**Implemented:** login issues `oday-session:*`; logout deletes only that token; revoked token cannot call `/session`.

**Tests:** `MobileSessionRevocationTest` PASS. Unauthenticated production `/session` and `/items` return 403.

**Remaining:**

- Legacy shared system tokens issued before this change remain valid until re-login.
- Logout of a legacy shared token stays local so the web admin token is not destroyed.
- Create-only management bypass is fixed locally, not on production.
- Real multi-device login/logout on Windows/Android/PWA was not executed.

**Status:** local PASS for session revocation; production new session lifecycle FAIL until backend deploy; device verification MANUAL REQUIRED.

### 09. Cross-device synchronization — local implemented, production FAIL, timing MANUAL REQUIRED

**Mechanism:** visible clients poll `GET /api/oday/mobile/revision` about every 4 seconds, back off to 30 seconds, then invalidate finance queries. This is interval sync, not instant push. Query refresh remains 12 seconds, 20 seconds after error.

**Remaining:** `/revision` is not on Railway `90cd46b`. Actual 3–5 second propagation was not measured on Web, Windows, Android, or Apple. Hidden/background mobile behavior was not measured on a device.

**Status:** local implementation present; production FAIL; latency MANUAL REQUIRED.

### 10. Office notes and shared settings sync — local PASS, production FAIL

Notes skip overwrite while dirty or focused. Office settings reload on revision unless a save is in progress. Device-only preferences stay separate from office settings where the current UI already does so. Production still has the old settings contract.

### 11. Windows-only local backup configuration — local PASS, production/device MANUAL REQUIRED

Non-desktop UI hides folder selection and no longer calls `showDirectoryPicker`. `local_mode` accepts `desktop` only. Server `test-local` now refuses to create or validate a Windows path on the API host. Folder validation stays in Electron `pickFolder`.

**Remaining:** any authorized owner token can still PUT `local_folder_path` to the company backup settings. The UI no longer offers that on mobile, but the API does not have a cryptographic desktop identity. Real office-folder selection was not executed.

### 12. Automatic download and Windows-local retention — local PARTIAL, device MANUAL REQUIRED

Policy in code: intradaily 48 hours, 30 daily, 12 monthly, protect newest. Renderer retention uses `windowsRetention.js`. Background Electron retention now uses the same 48/30/12 keep rules and still deletes only `ODAY-Backup_####_*.zip.enc` regular files.

**Remaining:** actual writes while the PC is asleep or powered off cannot occur. No Windows service was installed. Office-PC retention was not executed. Server staging remains capped at 3 pending archives and 6-hour TTL; missed snapshots after purge cannot be fabricated.

**Status:** code PASS for safety boundaries; real Windows execution MANUAL REQUIRED.

### 13. Google Drive and disaster recovery — PARTIAL / MANUAL REQUIRED

Drive remains optional. Unconnected owner account is not a defect. Callback route exists and returned 302 without exposing tokens. OAuth on a real owner account was not executed.

App restore endpoint remains disabled (`BackupRestoreBlockedTest` PASS). Isolated RelD1 restore drill was skipped. Production SQL dump exists locally at `storage/exports/railway-backups/production-20261231.sql` but `RailwayFullRestoreDrillTest` requires port 3308 / `ODAY_RAILWAY_DRILL=1` and was not run. Production restore was not attempted.

**Status:** disablement PASS; isolated restore BLOCKED / not executed; Drive connection MANUAL REQUIRED.

### 14. Railway API compatibility — FAIL on production

See matrix in section L. Health is not readiness. Trial-plan metadata was observed. No deploy was attempted.

### 15. Railway IaC — BLOCKED, not applied

CLI 5.91.2 warns that Config as Code is deprecated and that existing files keep working until 2027-01-01. Today is 2027-01-02. The active deployment still shows the previous `railway.toml` property mapping. `.railway/railway.ts` has unrelated local edits that were not applied. No `railway config migrate` or cutover was run.

**Status:** BLOCKED pending explicit approval; independent app fixes were not held for IaC.

### 16. Windows / Android / Apple architecture — local PASS for canonical UI, installed-client MANUAL REQUIRED

Production UI is Vercel. Android production policy tests reject localhost fallback. Electron loads the canonical UI URL. A legacy Windows install with a stored localhost `serverUrl` is not automatically rewritten by `loadStoredServerUrl()`. That remains a MANUAL check on office PCs.

Native rebuild is not required for ordinary remote UI changes. Windows rebuild is required only if installed clients need the new backup IPC (`listFiles` / `deleteFile`).

### 17. Apple PWA — source PASS, install MANUAL REQUIRED

Manifest is standalone, RTL, with Apple icons. Service worker does not cache API, documents, tokens, or navigations. Vitest PWA tests passed. Real iPhone/iPad install, safe-area, keyboard, and session restore were not executed.

### 18. Independent Windows and Android releases — local PASS, production historical mixed tag remains

Workflow now triggers on `desktop-v*` and historical `v1.0.*` only. Parser selects highest Windows semver with `ODAY-OS-Setup.exe` and highest Android `versionCode`. Fallback JSON matches currently published 1.2.0 assets so a downgrade to 1.0.7 is not advertised.

Production still serves the historical mixed tag `v1.2.0`. Windows 1.2.0 is published and offered; do not force 1.0.7. Artifact Authenticode signing was not claimed. APK upgrade from a previous signed build was not executed on a device.

### 19. UI and workflow quality — preserved, not redesigned

No visual redesign was done. Conflict and backup messages stay in Arabic. Raw directory-picker AbortError is no longer shown because the picker is Windows-only.

### 20. PDF, printing, documents, exports — BLOCKED / MANUAL REQUIRED

`RelB1InvoicePdfTest` is opt-in and was skipped because `ODAY_RELB1` was unset and `SNAPPDF_CHROMIUM_PATH` was empty. Production PDF generation was not re-measured. Physical Windows printing MANUAL REQUIRED. Android open/share MANUAL REQUIRED.

Document upload/download roundtrip passed in `QaAuthExportAttachmentTest`.

### 21. Market rates and gold — local PASS, live provider MANUAL

Unit tests cover stale labeling, no fabricated prices, and no older overwrite. Authenticated snapshot test passed. Refresh-stale HTTP test skipped because it still uses the Phase 1B login path. Compact UI was preserved. Rates are informational and do not rewrite historical accounting records.

### 22. Performance and Railway cost — PARTIAL

No Redis, websocket, or paid service was added. Revision poll is one company fingerprint. Volume 59/500 MB. Production PDF/OOM and query-count measurements were not repeated.

### 23. Automated testing — executed, with explicit skips

See section O. Skipped tests are not PASS.

### 24. Acceptance matrix — see section V table

### 25. Release gates

| Gate | Result |
|---|---|
| A Data integrity | Local PASS for covered paths. Remaining Invoice Ninja update concurrency FAIL. Production FAIL. |
| B Accounting | Local PASS for report currency separation. Production profit API absent. Large-data production reconciliation not run. |
| C Security | Local session revocation and create-only denial PASS. Production management 404. |
| D Compatibility | FAIL. Frontend `2c9ccf7`, backend `90cd46b`, new routes absent. |
| E Backup | Local boundary PASS. Isolated restore and office Windows retention not executed. |
| F Client sync | Implemented locally. Production timing not measured. |
| G Release distribution | Parser/workflow fixed locally. Production still mixed `v1.2.0`. |
| H Regression | Local automated suites PASS with 12 skips. Device/print/PWA not executed. |

Unconditional READY is not issued.

### 26–28. Deployment, deliverables, execution order

Independent implementation and local tests that could be run were completed. Production deploy was not requested as a substitute for remaining local work. Remaining blockers are listed in section T.

---

## E. Specific verification items 1–21

1. **Financial integrity and concurrency** — local PASS for dead debts, cheque lock, payroll 422, expense idempotency. FAIL for unversioned invoice/payment/client updates. Production FAIL.
2. **Dead-debt lost-update prevention** — local PASS. Production FAIL, old API.
3. **Offline stale-write protection** — local PASS for dashboard items: 409 keeps dirty/conflict and does not rebase timestamp. Production FAIL.
4. **Financial idempotency** — local PASS when a key is sent for payments, invoices, payroll, cheques, expenses. FAIL if a client omits the key. Production FAIL, table not migrated.
5. **Project profitability and multi-currency** — local PASS for separate buckets and backend aggregation. Production FAIL, route absent. Float conversion remains a precision limitation.
6. **Administrator CRUD and reversals** — local PASS for management tests after stamp/permission fixes. Production FAIL, 404.
7. **Permissions, isolation, token revocation** — local PASS for covered tests. Production protected routes 403 without token; new session lifecycle not deployed.
8. **Cross-device sync Web/Windows/Android/PWA** — not executed on real clients. MANUAL REQUIRED / production BLOCKED.
9. **Actual latency and reconnect** — not measured. MANUAL REQUIRED.
10. **Notes and settings sync** — local code PASS. Production FAIL until deploy. Device timing MANUAL REQUIRED.
11. **Windows-only local backup configuration** — local UI/API boundary PASS. Office PC MANUAL REQUIRED.
12. **Download and retention 48h / 30 daily / 12 monthly** — local code PASS. Office PC MANUAL REQUIRED.
13. **Google Drive optional** — connection MANUAL REQUIRED. Unconnected is not a defect.
14. **Encryption, integrity, isolated restore** — encryption and checksum paths exist. Isolated restore not executed. BLOCKED / MANUAL REQUIRED.
15. **Railway API compatibility and pending migrations** — FAIL / BLOCKED. migrate:status not queried.
16. **Railway IaC** — not applied. BLOCKED.
17. **Independent release tracks** — local PASS. Production still mixed historical tag.
18. **Updater and download center** — production download metadata PASS for currently published 1.2.0 assets. Native upgrade on installed clients MANUAL REQUIRED.
19. **PDF, A4 print, documents, exports** — documents PASS locally. PDF drill skipped. Print MANUAL REQUIRED.
20. **Market rates stale handling** — unit PASS. One HTTP refresh test skipped.
21. **Performance and Railway consumption** — volume observed. Full production performance measurement not repeated.

---

## F. Financial reconciliation evidence

Local deterministic examples:

| Case | Expected | Actual | Result |
|---|---|---|---|
| Same-currency project helper, income 1000, expenses 200 | profit 800 | 800 | PASS |
| Mixed ILS 1000 and USD 200 | separate buckets, no combined total | separate buckets | PASS |
| Office summary MySQL verification | every eligible row, currencies apart | assertion passed | PASS |
| Expense retry with same key | one expense | one expense, replay header | PASS |
| Two intentional expenses, same amount, different keys | two expenses | two expenses | PASS |

No production financial totals were queried or changed.

---

## G. Concurrency and idempotency evidence

- Two dead-debt creates both preserved.
- Stale dead-debt revision 1 rejected after revision 2; amount 999 was not stored.
- Two cheque-clear HTTP workers created one payment.
- Management stale stamp returned 409.
- Management omitted stamp returned 422 after the remaining fix.
- Expense retry with `qa-expense-retry-1` returned the same id.

Not demonstrated: two live browsers editing the same invoice through Invoice Ninja PUT.

---

## H. Synchronization timing

Measured production propagation: **not measured**. `/revision` is not deployed.

Designed interval after deploy: about 4 seconds while the tab is visible, plus existing query refresh. This must not be described as instant sync.

---

## I. Authentication and permissions

- Production unauthenticated `/session` and `/items`: 403 Invalid token.
- Local logout revokes only the presented `oday-session:*` token.
- Create-only user can inspect a client and cannot archive it: 403.
- Limited user cannot change backup settings: 403.
- Superuser required for backup manage routes.

---

## J. Backup scheduling and retention

Scheduler tests passed for due/skip rules, encryption requirement, and change fingerprint budget. Server no longer deletes Windows files. Windows deletion is limited to managed encrypted backup names.

Background process behavior:

- Window closed but Electron process alive: background sync can still download, using the stored folder path.
- App fully exited, PC asleep, or PC powered off: no local write.

Missed recovery points after staging TTL are recorded as missed, not recreated as fake history.

---

## K. Restore verification

- Application restore endpoint remains disabled.
- RelD1 isolated seed/verify drill skipped.
- Railway full SQL restore drill skipped.
- No restore was performed against production or the local business database `oday-system-mysql-1` on port 3306.

---

## L. API compatibility matrix

| Endpoint | Method | Auth | Local code | Production `90cd46b` | Clients |
|---|---|---|---|---|---|
| `/api/oday/mobile/health` | GET | none | present | 200 JSON | all |
| `/api/oday/mobile/session` | GET | token | present | 403 without token | all |
| `/api/oday/mobile/items` | GET | token | present | 403 without token | all |
| `/api/oday/mobile/revision` | GET | token | present | HTML 200, not API | all after deploy |
| `/api/oday/mobile/dead-debts` | GET/POST | token | present | HTML 200, not API | all after deploy |
| `/api/oday/mobile/projects/{id}/profit` | GET | token | present | HTML 200, not API | all after deploy |
| `/api/v1/oday/management/inspect` | POST | token | present since `573c1e3` | 404 | admin UI |
| `/api/v1/payments` | POST | token | idempotency middleware | older backend | all |
| `/api/v1/expenses` | POST | token | idempotency middleware | older backend | all |
| `/api/backup/google/callback` | GET | OAuth state | present | 302 | Drive connect |
| `/api/backup/test-local` | POST | superuser | now refuses host-side Windows validation | older backend may still validate | Windows |

A Vercel UI that calls `/dead-debts` or `/revision` must not ship before a compatible Railway deploy.

---

## M. Windows / Android release matrix

| Track | Production download center | Local parser | Notes |
|---|---|---|---|
| Windows | 1.2.0 `v1.2.0`, Setup.exe 85,795,944 bytes | highest Windows semver with Setup.exe | already published; do not force 1.0.7 |
| Windows updater | `latest.yml` version 1.2.0 | uses GitHub asset | sha512 present in metadata |
| Android | 1.2.0 vc4, APK 114,165,259 bytes | highest versionCode | keep package identity and signing |
| Future Windows | n/a | `desktop-v*` or historical `v1.0.*` | Android tags will not start Windows publish |
| Fallback JSON | Windows 1.2.0 / Android 1.2.0 | matches current assets | not a 1.0.7 downgrade |

Windows code signing is not claimed. APK signing identity was not re-verified on a device in this pass.

---

## N. Apple PWA

Source and Vitest checks passed for manifest, standalone display, and cache policy. Real device install: MANUAL REQUIRED. The PWA is not advertised as an App Store app.

---

## O. Test commands and actual results

```text
cd dashboard && npm test
Test Files  31 passed (31)
Tests  176 passed (176)

cd oday-mobile && npm test
Test Files  4 passed (4)
Tests  11 passed (11)

php -d memory_limit=512M vendor/phpunit/phpunit/phpunit -c phpunit.qa-isolated.xml --display-skipped --testdox
Tests: 173, Assertions: 603, Skipped: 12
OK, but some tests were skipped
```

`ConcurrentChequeClearTest` was re-run during handover against the committed worker `deploy/qa/concurrent_cheque_clear_worker.php` and passed. `BackupServerStagingTest` was also re-run after restoring the committed file and passed.

Dashboard Vitest includes Electron tests: `trustedOrigins`, `vaultCodec`, `printName`. It does not launch a packaged Electron app.

No production-compatible Windows installer or APK was rebuilt.

### The 12 skipped PHPUnit tests

1. **`MarketRatesApiTest::test_refresh_does_not_force_updated_label_on_stale_data`**  
   Skip reason in source: Phase 1B office user / database unavailable. Under `ODAY_QA_AUDIT=1` this method still logs in as `phase1b.office@example.test` instead of using the QA mock token. The login is not available on `oday_qa_audit`, so the test skipped. Not PASS. Stale labeling is still covered by `MarketRatesServiceTest`.

2. **`Phase1bLiveIntegrationTest::test_mobile_login_health_and_project_crud_via_api`**  
   Opt-in. Skipped because `ODAY_PHASE1B` was not `1`. Requires disposable DB `oday_phase1b` on port 3307. That database was not running.

3. **`Phase1cCompanyIsolationLiveTest::test_two_companies_cannot_access_each_others_clients_or_projects`**  
   Opt-in. Skipped because `ODAY_PHASE1C` was not `1`. Same 3307 live drill requirement.

4. **`OfficeReportAggregationTest::test_sums_more_than_one_thousand_payments_for_one_company_and_currency`**  
   Skipped because `pdo_sqlite` is not installed. SQL aggregation of 1000+ payments was not executed in this class. Related MySQL coverage exists in `FinancialMysqlVerificationTest` and `OfficeReportFiguresTest`, but this specific sqlite test did not run.

5. **`OfficeReportAggregationTest::test_does_not_add_different_currencies_into_one_total`**  
   Same `pdo_sqlite` skip.

6. **`OfficeReportAggregationTest::test_month_filter_open_invoices_and_deleted_records`**  
   Same `pdo_sqlite` skip.

7. **`OfficeReportAggregationTest::test_empty_company_returns_zero_without_mixing`**  
   Same `pdo_sqlite` skip.

8. **`RailwayFullRestoreDrillTest::test_production_sql_restores_with_integrity_checks`**  
   Opt-in. Skipped because `ODAY_RAILWAY_DRILL` was not `1`. Requires isolated port 3308 and the local production dump. Not executed. Not PASS.

9. **`RelB1InvoicePdfTest::test_existing_invoice_pipeline_renders_a_local_pdf`**  
   Opt-in. Skipped because `ODAY_RELB1` was not `1`. Also requires `SNAPPDF_CHROMIUM_PATH`, which was empty.

10. **`RelB2SeedTest::test_seed_desktop_account`**  
    Opt-in. Skipped because `ODAY_RELB2_SEED` was not `1`. Requires DB `oday_relb2` on port 3307.

11. **`RelD1RecoveryDrillTest::test_seed_representative_records`**  
    Opt-in. Skipped because `ODAY_RELD1_PHASE` was unset. Requires isolated DB `oday_reld1_source` on port 3307.

12. **`RelD1RecoveryDrillTest::test_restored_application_reads_records`**  
    Opt-in. Skipped because `ODAY_RELD1_PHASE` was not `verify`. Requires isolated DB `oday_reld1_target` on port 3307.

These 12 skips are unavailable tests, not passes.

---

## P. Performance and infrastructure

- Visible revision poll: about every 4 seconds per open client after deploy.
- Hidden tabs skip the revision tick.
- Failed polls back off.
- Railway volume 59 MB / 500 MB.
- No new paid infrastructure.
- Production query-count, PDF memory, and CPU measurements were not repeated.

---

## Q. Migration requirements

1. Inspect `php artisan migrate:status` on production after a verified recovery point.
2. Apply pending additive migrations once, including management audits if missing and `2027_01_02_120000_create_oday_request_idempotency_table`.
3. Keep `ODAY_RUN_MIGRATIONS_ON_BOOT=false` except for a deliberate one-shot window.
4. Do not `migrate:fresh`, truncate, or recreate MySQL/volumes.

If the idempotency table later contains rows, schema rollback is a forward-fix problem, not a blind down migration.

---

## R. Safe deployment and rollback sequence

Do not execute without explicit approval.

1. Confirm a verified paired MySQL + storage recovery point.
2. Record current Railway deployment `f38c22c9-6b9b-4d0a-a686-61db409a607f` / `90cd46b`.
3. Deploy this branch’s backend **before** the Vercel UI that calls `/dead-debts`, `/revision`, and `/projects/{id}/profit`.
4. Inspect migrate status. Apply only pending additive migrations once.
5. Smoke: health, unauthenticated 403, authenticated management inspect, dead debts, revision, project profit.
6. Deploy Vercel.
7. Rebuild Windows only if installed clients need the new backup retention IPC.
8. Keep offering Windows 1.2.0 or a newer `desktop-v*` build. Do not force 1.0.7.
9. Authenticated acceptance only with an approved synthetic QA company.
10. If smoke fails **before** new writes depend on the new schema, roll application code back to `90cd46b`. Do not restore production data merely to roll back code. If new schema rows exist, prefer a forward fix.

IaC cutover remains a separate approval.

---

## S. Remaining security and financial risks

- Production backend is older than GitHub `main` and this branch.
- Unversioned Invoice Ninja updates can still lose concurrent edits.
- Idempotency is opt-in per request header.
- Legacy shared tokens remain valid until re-login.
- Owner tokens can still write `local_folder_path` even though the mobile UI hides the control.
- Dead debts remain a locked JSON list rather than a dedicated table.
- Project profit decimal conversion still passes through float formatting.
- Server staging TTL of 6 hours can permanently drop unsynced snapshots.
- Windows 1.2.0 signing was not proven.
- CaC deprecation date has passed; IaC is not cut over.

---

## T. Remaining blockers

- Railway deploy of this branch.
- Production migrate:status and additive migrations.
- Vercel deploy after backend compatibility.
- Trial-plan deploy was not attempted.
- Real-device sync, PWA, print, Android share, Windows backup folder.
- Isolated restore drills.
- PDF drill without Chromium path.
- `pdo_sqlite` missing.
- Port 3307 live drills not running.

---

## U. Operator actions

1. Approve a paired production backup.
2. Approve Railway backend deploy of this branch.
3. Approve one-shot additive migrations after status inspection.
4. Approve Vercel deploy only after backend smoke succeeds.
5. On the office Windows PC, confirm the backup folder and that retention removes only managed backup files.
6. Manually verify iPhone/iPad PWA install and a physical office printer.
7. Do not apply Railway IaC or change billing without a separate approval.

---

## V. Acceptance matrix

| # | Area | Status | Notes |
|---|---|---|---|
| 1 | Login/logout | local PASS / production MANUAL | New session revoke not deployed |
| 2 | Session expiry/revocation | local PASS | Legacy tokens remain until re-login |
| 3 | Owner/admin permissions | local PASS | Production management 404 |
| 4 | Restricted employee | local PASS for create-only denial | Broader role matrix not fully device-tested |
| 5 | Company isolation | local PASS | Live 1C drill skipped |
| 6 | Clients | local PASS | Production uses old backend |
| 7 | Projects | local PASS | |
| 8 | Invoices | local PARTIAL | Dashboard edit guards added; direct PUT still unversioned |
| 9 | Payments/receipts | local PASS for create idempotency | |
| 10 | Expenses | local PASS for retry key and full-page totals | |
| 11 | Cheques | local PASS | Concurrent clear PASS |
| 12 | Bank accounts | N/A for new work | Existing settings preserved; not re-certified on production |
| 13 | Employees | local PASS | Delete blocked when payroll exists via management rules |
| 14 | Payroll | local PASS | Duplicate pay 422 without key |
| 15 | Dead debts | local PASS | Production old API |
| 16 | Documents | local PASS | Upload/download roundtrip |
| 17 | Office notes | local PASS | Device sync MANUAL |
| 18 | Office settings | local PASS | |
| 19 | Activity log | local PASS | Production audits 404 |
| 20 | Financial calculations | local PASS for reports | Production not reconciled |
| 21 | Project profitability | local PASS | Production route absent |
| 22 | Client balances | local PASS in report tests | |
| 23 | Currency handling | local PASS | No invented FX |
| 24 | Market rates and gold | local PASS | One HTTP skip |
| 25 | Search | N/A new work | Existing UI preserved |
| 26 | Filters | N/A new work | Existing UI preserved |
| 27 | Sorting | N/A new work | Existing UI preserved |
| 28 | Pagination | local PARTIAL | Invoices/expenses now page fully; some selectors still capped |
| 29 | Exports | local PASS for existing report CSV path | Full production export not rerun |
| 30 | PDF generation | BLOCKED | RelB1 skipped, no Chromium path |
| 31 | Windows native print | MANUAL REQUIRED | |
| 32 | Android documents/sharing | MANUAL REQUIRED | |
| 33 | Apple PWA | source PASS / install MANUAL | |
| 34 | Cross-device sync | BLOCKED on production | Timing not measured |
| 35 | Concurrent operations | local PASS for covered tests | Live two-device MANUAL |
| 36 | Offline/reconnect | local PASS for dirty preservation | Device reconnect MANUAL |
| 37 | Duplicate prevention | local PASS when keys/locks used | |
| 38 | Financial corrections | local PASS | Production 404 |
| 39 | Automatic backups | local PASS for scheduler tests | Production schedule not re-observed |
| 40 | Manual backups | local route present | Production not mutated |
| 41 | Windows local sync | MANUAL REQUIRED | |
| 42 | Windows retention cleanup | local code PASS / device MANUAL | |
| 43 | Google Drive | MANUAL REQUIRED | Unconnected is not a defect |
| 44 | Isolated restoration | BLOCKED | Drills skipped |
| 45 | Scheduler | local PASS | Production cron not re-certified |
| 46 | Health checks | PASS | Production 200 |
| 47 | API compatibility | FAIL | Backend behind frontend |
| 48 | Vercel UI updates | PASS for current `2c9ccf7` | New UI not deployed |
| 49 | Windows installer/update | PASS for published 1.2.0 metadata | Installed upgrade MANUAL |
| 50 | Android installer/update | PASS for published 1.2.0 vc4 metadata | Device upgrade MANUAL |
| 51 | Download center | PASS | HTTP 200 |
| 52 | Railway resource usage | PARTIAL | Volume observed only |
| 53 | Deployment rollback | prepared, not executed | |

Entity actions that are intentionally unsupported, such as deleting a paid invoice or a completed payroll row, remain N/A and must use cancel/archive.

---

## Final verdict

**NOT READY**

The stabilization branch contains real corrections and local test evidence. Production is still on Railway `90cd46b` and Vercel `2c9ccf7`. New APIs, management routes, and the idempotency table are not live. Twelve PHPUnit tests were skipped and are not counted as passes. Device, restore, PDF, and print verification remain incomplete. Remaining update-path concurrency on Invoice Ninja records is still a financial integrity limitation.

---

## W. Engineering handover

This is a reviewer handover, not a production release.

| Item | Result |
|---|---|
| Local branch | `stabilize/production-integrity-20270102` |
| Local HEAD at this report revision | `41502cdb97165f2efd23b6b57b0df908dab81349` |
| GitHub remote branch | not published |
| Push | **BLOCKED** |
| Merge to `main` | not performed |
| Tags | not pushed |
| Railway / Vercel deploy | not performed |
| Installer publication | not performed |
| Production migrations / IaC | not performed |

### Why the push was stopped

Read-only checks on 2027-01-02:

- Railway service `oday-os` auto-deploy is enabled, and the only deployment trigger is branch `main`. A feature-branch push would not deploy Railway production.
- GitHub Actions `Railway Docker build` runs only on `main`. `Desktop release (Windows)` runs only on tags `desktop-v*` and `v1.0.*`. A branch push without tags would not publish a Windows release.
- Vercel project `oday-os` is connected to `m7madi8/oday-os`. Production branch is `main`. `gitProviderOptions.createDeployments` is `enabled`. Ignored Build Step is `Automatic`. `dashboard/vercel.json` does not disable branch deployments. This branch changes dashboard files, so Vercel would create a Preview deployment.

Because the handover instruction forbids a Vercel deployment, the branch was not pushed.

To publish the branch later without a Vercel deployment, an operator must first disable Vercel Git deployments for this branch, or set Ignored Build Step to only build production, and then explicitly approve the push.

### Isolated QA reproduction

Required files already on the branch:

- `phpunit.qa-isolated.xml` — disposable MySQL `127.0.0.1:3309`, database `oday_qa_audit`
- `deploy/local/run-qa-audit.ps1`
- `deploy/local/mysql-shim/mysql.cmd` and `mysqldump.cmd`
- `deploy/qa/concurrent_cheque_clear_worker.php`
- `deploy/qa/README.md`

Handover re-run on isolated QA MySQL:

```text
php -d memory_limit=512M vendor/phpunit/phpunit/phpunit -c phpunit.qa-isolated.xml --filter "BackupServerStagingTest|ConcurrentChequeClearTest|QaAuditIsolationTest" --testdox
OK (4 tests, 27 assertions)
```

These four tests are additional confirmation. They do not replace the earlier full suite result of 173 tests, 603 assertions, 12 skipped.
