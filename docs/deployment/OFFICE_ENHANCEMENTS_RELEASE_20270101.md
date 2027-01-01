# Office enhancements + record management — release 2027-01-01

## Scope

**UI (missing office workflows):**

- Expenses → project link + category from office settings
- Unified client file sheet + `/clients/:id` URLs
- Project profitability card on project detail + `/projects/:id` URLs
- Dead debts centralized via existing `dead-debts-v1` dashboard item (MySQL `oday_dashboard_items`) with optional legacy local merge (user approval)

**Already implemented (do not duplicate):**

- Administrator record management (`/api/v1/oday/management/*`), `RecordActionsMenu`, Activity log UI
- Financial cancel/archive/restore with `oday_management_audits`

## Pre-deploy: management audit migration

**Do not replay migrations on production financial data without operator approval.**

On Railway (or staging clone), verify only:

```bash
php artisan migrate:status | findstr oday_management_audits
```

Expected once applied: `2027_01_01_150000_create_oday_management_audits_table` **Ran**.

Migration is idempotent (`Schema::hasTable` guard). It **creates a new table only**; it does not alter invoices, payments, or clients.

If status is **Pending**, run `php artisan migrate --force` once during the deploy window (not locally against production DB from this doc).

## Deploy sequence

1. **API (Railway):** deploy commit containing management routes + migration; confirm migration status above.
2. **UI (Vercel):** push `main`; confirm `ui-deploy.json` `buildId` matches commit.
3. **Smoke (owner):**
   - Create expense with project + category → appears on project profit card
   - Open `/clients/{id}` on second device/browser → same dead-debt list after save
   - Legacy dead-debt banner: merge only after explicit confirm

## Tests run for this release

```bash
cd dashboard && npm test -- --run
cd .. && php artisan test tests/Feature/Oday/RecordManagementApiTest.php
```

## Native shells

No Electron/APK rebuild required (Vercel UI only + API migration).