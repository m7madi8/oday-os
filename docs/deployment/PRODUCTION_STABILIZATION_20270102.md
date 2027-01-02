# ODAY OS — Production stabilization report (2027-01-02)

Branch: `stabilize/production-integrity-20270102`  
Base HEAD: `2c9ccf7ab8c03e36d92be886c30bc1cff305dcc7`  
This report covers locally implemented and tested corrections. Nothing in this pass was pushed, deployed, migrated on Railway, or published as a native release.

## A. Executive summary

Confirmed P0 defects from the historical audit were still present on `2c9ccf7`. Corrections were implemented on the stabilization branch and exercised against isolated QA MySQL (`127.0.0.1:3309`, database `oday_qa_audit`) plus dashboard Vitest.

Production is **not** ready for an unconditional READY verdict:

- Vercel UI build ID is `2c9ccf7`.
- Active Railway deployment is older: `90cd46b484a47e5cb0db22478f5022d2754c0a45` (created 2026-12-31).
- Record-management inspect still returns HTTP 404 on production.
- New dead-debt, revision, and project-profit APIs are not on the active Railway backend.
- Device-to-device timing, physical print, and Apple PWA install were not executed on real hardware in this pass.

Local verdict for the code on this branch: **CONDITIONALLY READY** after a compatibility-first backend deploy, additive migration, and frontend deploy.  
Production verdict today: **NOT READY**.

## B. Baseline Git and deployment SHA comparison

| Surface | Observed value | Evidence |
|---|---|---|
| Local / GitHub `main` | `2c9ccf7ab8c03e36d92be886c30bc1cff305dcc7` | `git rev-parse`, `git ls-remote` |
| Historical audit commit | `2c9ccf7` | assignment baseline |
| Vercel production UI | `2c9ccf7ab8c03e36d92be886c30bc1cff305dcc7` | `oday-ui-build-id` on `https://oday-os-two.vercel.app/` |
| Railway active deployment | `90cd46b484a47e5cb0db22478f5022d2754c0a45` | `railway deployment list --json`, id `f38c22c9-6b9b-4d0a-a686-61db409a607f` |
| Railway health | HTTP 200, `database: ok` | `GET /api/oday/mobile/health` |
| Railway volume | `oday-os-volume` mounted, 59 MB / 500 MB | `railway status` |
| Published downloads | Windows 1.2.0 and Android 1.2.0 from tag `v1.2.0` | `GET https://oday-os-two.vercel.app/api/releases` |

`90cd46b` is an ancestor of `2c9ccf7`. Record management landed in `573c1e3`, which is after the active Railway SHA. That is the cause of the production 404, not a missing route in current Git.

## C. Confirmed issues

| ID | Severity | Issue | Status on this branch |
|---|---|---|---|
| P0-DD | P0 | Dead debts saved as a whole `dead-debts-v1` list; concurrent additions could be lost | Fixed locally |
| P0-STALE | P0 | `flushDirty` rebased a rejected payload onto `server_updated_at` and retried | Fixed locally |
| P0-JSON | P0 | Missing MySQL dashboard table fell back to a shared JSON file | Fail-closed in production |
| P0-PROFIT | P0 | Project profit used the first 200 rows and mixed currencies | Fixed locally |
| P0-AUTH | P0 | Mobile login reused the company system token; logout did not revoke | Fixed locally |
| P0-POLL | P0/P1 | Query polling stopped after error; finance invalidation omitted reports | Fixed locally |
| P0-BACKUP | P0 | Non-Windows clients could pick a folder / set `local_mode=web`; server deleted Windows paths | Fixed locally |
| P0-REL | P0 | Generic `v*` Windows workflow and first-EXE parser published Windows 1.2.0 from the Android tag | Fixed locally; production metadata still shows the historical mixed release |
| P0-MGMT | P0 | Production management inspect 404 | Code exists; production deploy blocked pending approval |
| P0-PAY | P0 | Cash receipts omitted a client idempotency key; retries could duplicate | Fixed locally |

## D. Root causes and affected files

- Whole-list last-write-wins: `dashboard/src/pages/DeadDebts.jsx`, `dashboard/src/lib/deadDebts/deadDebtStorage.js`, `app/Http/Controllers/OdayDashboardController.php`.
- Stale replay: `dashboard/src/lib/storage.js`.
- Shared JSON fallback: `app/Services/OdayDashboardStore.php`.
- Paginated mixed-currency profit: `dashboard/src/lib/projects/projectProfit.js`, `dashboard/src/components/projects/ProjectProfitCard.jsx`.
- Shared system token: `app/Http/Controllers/Oday/MobileAuthController.php`.
- Polling/invalidation: `dashboard/src/lib/query.js`.
- Backup boundary: `BackupPanel.jsx`, `BackupEngine.php`, `BackupTieredRetention.php`.
- Release coupling: `.github/workflows/desktop-release.yml`, `dashboard/shared/releases/parseGithubReleases.js`.
- Production 404: Railway still serving `90cd46b`.

## E. Implemented changes

- Atomic dead-debt create/update/delete/import-missing with row lock on `dead-debts-v1`. Whole-list PUT is rejected with `use_record_api`.
- Dashboard item and office-settings writes require `expected_updated_at`. Server assigns the next timestamp. Clients no longer rebase a conflict.
- Dirty local notes/settings are not overwritten by a newer server copy.
- Production refuses the JSON dashboard fallback if `oday_dashboard_items` is missing. JSON keys are company-scoped when the fallback is used outside production.
- `GET /api/oday/mobile/revision` plus a 4-second visible-tab poll invalidates finance/report queries. Interval polling continues after errors with a 20s backoff.
- Project profit is aggregated on the backend from the complete dataset, grouped by currency. Invoice-linked payments without `project_id` use allocated paymentable amounts.
- Login issues a per-device `oday-session:*` token. Logout revokes only that token. Other devices keep their sessions.
- POST/PUT retries can send `Idempotency-Key`. Successful responses are replayed for the same company/user/key. Management actions keep their existing idempotency implementation.
- Cheque clearing reuses `oday-cheque-{id}` payment idempotency.
- Windows-only folder selection. Server stages local backups as `pending_sync` and does not write or delete Windows paths. Electron lists/deletes only verified `ODAY-Backup_####_*.zip.enc` files.
- Windows workflow now triggers on `desktop-v*` and historical `v1.0.*` only. Parser selects the highest Windows semver and highest Android `versionCode`.
- Fallback download manifest now matches the currently published Windows 1.2.0 / Android 1.2.0 assets so a forced downgrade to 1.0.7 is not advertised.

## F. Financial reconciliation evidence

Local helper test `summarizeProjectProfit`:

- Same currency, project `p1`, year 2026: income 1000, expenses 200, profit 800. PASS.
- Mixed ILS 1000 and USD 200: currencies kept separate, no combined total. PASS.

Backend `ProjectProfitService` uses `bcadd`/`bcsub` at 2 decimal places and returns one bucket per `currency_id`. No exchange rate is invented. Large-dataset reconciliation against production was not run.

## G. Concurrency and idempotency evidence

Isolated QA (`phpunit.qa-isolated.xml`):

- `DeadDebtConcurrencyTest`: two independent creates both preserved; stale revision 1 rejected after revision 2; whole-list PUT returns 409 `use_record_api`. PASS.
- `ConcurrentChequeClearTest`: two HTTP workers did not create two payments. PASS, using a temporary copy of the worker extracted from Git because the working-tree file is an unrelated local deletion and was left untouched.
- Payroll duplicate pay without an idempotency key still returns 422 and does not create a second expense. PASS (`PayrollApiTest`, `FinancialMysqlVerificationTest`).
- Dashboard cash/invoice/payroll/cheque creates now send a stable per-submit `Idempotency-Key`.

## H. Cross-device synchronization timing

Mechanism: visible clients poll `GET /api/oday/mobile/revision` about every 4 seconds, then invalidate affected queries. This is interval-based, not instant push.

Measured production propagation: **not measured**. The revision route is not on Railway `90cd46b`. Unauthenticated GET currently falls through to the HTML shell.

Target after deploy: other active devices refresh within about 3–5 seconds under normal conditions.

## I. Authentication and permissions

- Unauthenticated production `GET /api/oday/mobile/session` and `/items`: HTTP 403.
- Local `MobileSessionRevocationTest`: logout deletes only the presented `oday-session:*` token; the other device token still reaches `/session`; the revoked token receives 403. PASS.
- Existing system tokens issued before this change remain valid until those clients log in again. Logout of a legacy shared system token stays local so the web admin token is not destroyed.
- Record-management authorization tests passed locally. Production management routes remain undeployed.

## J. Backup scheduling and retention

Required policy remains: ~2h intraday when data changed, daily, monthly; retain 48h / 30 days / 12 months; protect the latest verified backup.

This pass changed execution boundaries:

- Non-Windows UI no longer offers folder selection or `showDirectoryPicker`.
- Server `local_mode` accepts `desktop` only.
- Server no longer copies to or deletes from a Windows path.
- Windows renderer/background sync downloads pending archives, then deletes only managed filenames that are known to the run list and outside the keep set.

Actual Windows folder writes while the PC is asleep or powered off: **not possible**. Background Electron sync runs only while the desktop process is alive. No Windows service or scheduled task was installed.

## K. Backup/restore verification

- `BackupRetentionLocalSafetyTest` now asserts the API host does not delete local Windows files, including unrelated files. PASS.
- Isolated restore drill `RelD1RecoveryDrillTest` remains opt-in and was skipped (2 skips) because `ODAY_RELD1_PHASE` was not set.
- Production restore was not executed.
- Google Drive was not connected in this pass. An unconnected owner account is not classified as a defect.

## L. API route compatibility matrix

| Endpoint | Method | Auth | Local code | Production `90cd46b` | Clients |
|---|---|---|---|---|---|
| `/api/oday/mobile/health` | GET | none | present | 200 | all |
| `/api/oday/mobile/session` | GET | token | present | 403 without token | all |
| `/api/oday/mobile/items` | GET | token | present | 403 without token | all |
| `/api/oday/mobile/revision` | GET | token | added | not deployed (HTML fallback) | all after deploy |
| `/api/oday/mobile/dead-debts` | GET/POST | token | added | not deployed | all after deploy |
| `/api/oday/mobile/projects/{id}/profit` | GET | token | added | not deployed | all after deploy |
| `/api/v1/oday/management/inspect` | POST | token | present since `573c1e3` | 404 | admin UI |
| `/api/v1/payments` | POST | token | idempotency middleware added | older backend | web/desktop/mobile |
| `/api/v1/employees/{id}/pay` | POST | token | present | older or partial | payroll UI |

A frontend that calls `/dead-debts` or `/revision` must not ship before a compatible Railway deploy.

## M. Windows/Android release-version matrix

| Track | Production download center | Local parser after this branch | Notes |
|---|---|---|---|
| Windows | 1.2.0 from `v1.2.0`, Setup.exe 85,795,944 bytes | Highest Windows semver with `ODAY-OS-Setup.exe` | 1.2.0 is already published; do not force 1.0.7 |
| Android | 1.2.0 vc4 from `v1.2.0` | Highest `versionCode` | Keep package identity and signing |
| Future Windows | n/a | tags `desktop-v*` or historical `v1.0.*` | Android `v1.3.0` will not start a Windows publish |
| Fallback JSON | previously Windows 1.0.7 | Windows 1.2.0 / Android 1.2.0 | Matches current GitHub assets |

Windows 1.2.0 artifact signing was not re-verified in this pass. Do not claim code signing without inspecting the installed binary.

## N. Apple PWA verification

Source checks:

- Manifest `display: standalone`, `start_url: /`.
- Service worker refuses API, navigation documents, `/api/releases`, and authenticated requests.
- Vitest PWA cache/manifest/display-mode tests passed.

Real iPhone/iPad install, safe-area, and session restore: **MANUAL REQUIRED**.

## O. Test commands and actual results

```text
cd dashboard && npm test
Test Files  30 passed (30)
Tests  175 passed (175)

php -d memory_limit=512M vendor/phpunit/phpunit/phpunit -c phpunit.qa-isolated.xml
Tests: 168, Assertions: 579, Skipped: 12
OK, but some tests were skipped
```

QA migrate applied only `2027_01_02_120000_create_oday_request_idempotency_table` on `oday_qa_audit`.

Skipped tests are skipped, not PASS. Includes opt-in recovery drill phases.

## P. Performance and infrastructure findings

- Revision poll is one cheap company fingerprint every ~4s per visible client, plus existing 12s query refresh.
- Failed polls back off up to 30s. Hidden tabs skip the revision tick.
- Railway app volume observed at 59 MB / 500 MB.
- No Redis, websocket, or new paid service was added.
- Production PDF/OOM measurement was not repeated in this pass.

## Q. Migration requirements

Additive migration required before idempotent financial retries work:

- `database/migrations/2027_01_02_120000_create_oday_request_idempotency_table.php`

If the table is absent, the middleware currently skips itself so older deploys do not 500. After the backend that sends `Idempotency-Key` is live, apply the migration once.

`ODAY_RUN_MIGRATIONS_ON_BOOT` must stay a deliberate one-shot. Do not `migrate:fresh`. Do not recreate MySQL or volumes.

Also required on Railway if not already applied from later Git commits (`573c1e3` and after): management audit tables and any other pending additive migrations. Production migrate status was not queried in this pass.

## R. Deployment and rollback sequence

Do not execute without explicit approval.

1. Confirm a verified paired MySQL + storage recovery point.
2. Record current Railway deployment `f38c22c9-6b9b-4d0a-a686-61db409a607f` / `90cd46b`.
3. Deploy compatible backend from this branch **before** the Vercel UI that calls the new routes.
4. Inspect `php artisan migrate:status`. Apply only pending additive migrations once.
5. Smoke: health, unauthenticated 403 on protected routes, management inspect authenticated, dead-debt list, revision, project profit.
6. Deploy Vercel UI.
7. Rebuild Windows only if native backup retention IPC is required for installed clients. Remote UI changes do not require an APK rebuild.
8. Verify `/api/releases` still offers Windows 1.2.0 or a newer desktop tag, and Android 1.2.0 vc4 or higher.
9. Authenticated acceptance only with an approved synthetic QA company.
10. Rollback application code to `90cd46b` if smoke fails **before** new writes depend on the new schema. Do not restore production data merely to roll back code. If the idempotency table has new rows, prefer a forward fix.

IaC cutover was not applied. Existing `.railway` working-tree edits were left untouched.

## S. Commit list

- `279f44b` fix(api): make office writes, sessions, and financial retries concurrency-safe
- `763f101` fix(dashboard): stop stale overwrites and keep finance views in sync
- `7591c8b` fix(backup): keep local backup writes and retention on Windows only
- `2447d0e` fix(releases): separate Windows publishing from Android tags
- `3e62b1a` test(docs): record stabilization evidence and remaining production blockers

Unrelated dirty files were not staged.

## T. Remaining blockers

- Production Railway backend is `90cd46b`, behind GitHub `main` `2c9ccf7` and behind this stabilization branch.
- Management inspect/act/audits are 404 on production.
- New APIs and the idempotency table are not on production.
- Cross-device timing, real-device PWA, Android PDF share, and physical Windows printing were not executed here.
- Trial-plan Railway metadata was observed; no deploy was attempted.
- Unrelated pre-existing working-tree changes remain uncommitted.

## U. Operator actions

1. Approve a paired production backup, then approve Railway backend deploy of this branch.
2. Approve the one-shot additive migration after `migrate:status`.
3. Approve Vercel deploy only after backend smoke succeeds.
4. On the office Windows PC, confirm the backup folder and that retention removes only `ODAY-Backup_*.zip.enc` files.
5. Manually verify iPhone/iPad PWA install and a physical office printer.
6. Do not apply Railway IaC or change billing.

## V. Final verdict

**NOT READY** for production use of the new integrity guarantees.

Local implementation and isolated tests for the confirmed P0 defects are in place. Production still runs an older backend, still advertises the historical mixed `v1.2.0` release, and has not received the new migrations or API contracts.

Differentiated status:

- Implemented: yes, on the stabilization branch.
- Tested locally: yes, Vitest 175/175 and QA PHPUnit 168 tests / 12 skipped.
- Verified on actual production: health, Vercel build ID, release metadata, unauthenticated 403 on existing protected routes, management 404.
- Verified on real devices: no.
- Awaiting deployment: yes.
- Manual verification required: Windows backup folder, printer, Apple PWA, Android share.
- Externally blocked: production deploy, production migration, release publication, IaC cutover.
