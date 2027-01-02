# Stabilization follow-up — 2027-01-02
Base: `d306abe03da0d961281c191c25e7e8e49d086db7` on `stabilize/production-integrity-20270102`.

## Changes and evidence
| Risk | Correction | Evidence |
|---|---|---|
| Keyed requests silently proceed without idempotency table; DB write and replay result commit separately | Missing table fails closed (503). Same DB transaction covers reservation, mutation and replay record. Failed/exceptional requests roll back. Different payload, query or permission state conflicts. Non-JSON keyed requests are rejected. | PHP 8.3 parser; existing retry test plus new validation/conflict regression. MySQL integration pending CI. |
| Project card and office report disagree, amounts rounded before aggregation, display uses office currency | One shared grouped DECIMAL(20,6) aggregation for both; direct assignment takes precedence over invoice allocations; separate stored currencies; exact string rendering. Project financial endpoint enforces project access and report permission (admin allowed). | 5 executed PHP/BCMath fixtures, 3 new executed frontend formatting tests; MySQL reconciliation regression added but pending CI. |
| Timestamp-only update checks miss same-second changes; project polling replaces unsaved draft | Opaque content versions for client/project/invoice/expense/payment API responses, checked inside row-locked transaction when supplied. Canonical editors send version from opening snapshot and fail closed if unavailable. Paid/partial versioned invoice money edits blocked. | Executed record-version frontend tests; backend stale-update regression added pending CI. |
| Client editing sends replacement array with only first contact, deletes additional contacts | Preserve secondary contact IDs and delivery flags. | Executed frontend preservation test. |
| Print filename path separators depend on test host OS | Platform-independent basename using Windows path semantics, including POSIX separators. | Reproduced 1 failing baseline test on Linux; full dashboard suite now passes. |

## Verification
- Dashboard Vitest **181/181**; Vite production build **PASS** (existing chunk-size warning remains).
- Mobile Vitest **11/11**.
- PHP 8.3 WebAssembly parser: all 18 changed PHP files parsed; five actual BCMath decimal fixtures passed. This is not a substitute for Laravel/MySQL integration.
- Prior Cursor results remain historical, not a re-execution: 173 PHPUnit tests, 603 assertions, 12 skipped.
- Added branch-scoped GitHub Actions QA with a synthetic, disposable MySQL service. No deploy jobs or real credentials. Await actual run before release. No local native PHP/MySQL or Docker available in the reviewer environment.

## Compatibility and limits
- Preserve the existing office-report recognition policy, including pending payments and exclusion of archived records. This is a business policy, not a new assertion that pending money has settled. Confirm accounting policy with Oday before changing it globally.
- The idempotency transaction protects DB effects for keyed JSON requests; external side effects and legacy requests without keys are not certified. Previously stranded started keys require operator reconciliation; do not retry by inventing a fresh key.
- Optimistic version preconditions are sent by the canonical UI, but remain optional for legacy Invoice Ninja API callers. Native shells must load the new UI; old unversioned API integrations and management timestamp-only mutations remain a limitation. No legacy token revocation performed.
- No production deployment, migration, data access/write, IaC apply or release tag. Existing production backend is old. A feature-branch preview may run against the old API; it is not a production acceptance environment.
- Before production, require fresh verified paired backup, isolated restoration, passing integration tests, approved migration/deploy order (backend then UI with a controlled write pause), and live read-only health/route checks. Device synchronization, real printer, PDF and Windows backup retention still need genuine on-device verification. Google Drive may remain unconnected until Oday connects his account.

**Verdict: NOT READY for production handoff pending Laravel/MySQL and live compatibility/device gates.**

### Second pass: real MySQL QA and Windows backup safety
- GitHub Actions run [53312036971](https://github.com/m7madi8/oday-os/actions/runs/53312036971) initialized an actual MySQL 8.0 service, composer dependencies, seeded synthetic data and ran 17 targeted PHPUnit cases: 16 passed, 1 failed, 132 assertions. Failure was a fixture using six decimal places in `paymentables.amount/refunded`, whose existing DB schema is DECIMAL(16,4). Corrected the fixture to assert exact stored four-place allocations with six-place direct payments; no DB precision migration or silent rounding of aggregate values.
- Native backup folder is now a device-local capability granted only by the Electron folder picker, not by the server's string path. A single serialized native manager covers renderer and background operations. Requires SHA-256, exclusive atomic installation, records locally confirmed files, refuses an altered/existing unrelated file, and refuses deletion unless another verified copy remains. Remote status/retention alone cannot authorize deletion. Background requests are serialized, time-bounded and restricted to the production API.
- Four new filesystem integration tests (temporary directories, actual files, checksum/path/last-copy checks) pass. Dashboard Vitest **185/185**; Vite build passes. Actual Windows verification is still required, including picking the folder again and using an NTFS filesystem that supports exclusive hard links. Existing files without a local verified manifest are deliberately retained. Installed Windows shells need a new forward-version native release to receive these changes; no installer was built or published by this follow-up.
- Second CI run will repeat targeted and full isolated QA. Do not use this report as production approval.


### Third pass: full-run evidence and cross-device refresh
- Run [53312681278](https://github.com/m7madi8/oday-os/actions/runs/53312681278): targeted MySQL tests passed. Full run executed 178 tests, 625 assertions, 8 skipped, 4 errors (SQLite report fixtures had not kept up with current DB schema), 1 failure (parallel cheque worker created no payment; the old test did not report HTTP status when this happened). Do not count these as passed.
- Update report fixture with current refund/status, company/client settings and allocation schema; use equivalent SQLite scalar JSON extraction while retaining MySQL SQL. Explicitly pass the isolated QA environment to both worker processes, use the configured app URL, and fail with the HTTP status and exception class/location for unexpected responses.
- Durable atomic increment for server-side company mutations, included in the revision endpoint. Frontend poll avoids overlapping requests; a delayed settings read cannot reset the version of an unsaved edit; failed initial settings read cannot enable writes of defaults. An update arriving during an edit remains pending until the edit is saved or discarded. Added integration coverage for successive revision changes.
- Pending new isolated run; no production changes.
