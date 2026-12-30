# OCI production acceptance checklist

Run against the live API hostname (`https://<ip-dashes>.sslip.io`) and Vercel dashboard after deployment.

## Automated (server)

```bash
bash deploy/oci/smoke-test.sh "https://YOUR_SSLIP_HOST"
```

## Manual

| Area | Check | Pass |
|------|--------|------|
| HTTPS | `REQUIRE_HTTPS`: HTTP API returns redirect or non-success; HTTPS health `ok` | |
| Auth | Login, logout, wrong password, invalid token | |
| Dashboard | Sidebar routes, URL refresh on invoices/clients/cheques | |
| Financial | Invoice/payment/expense decimals; office-summary | |
| Cheques | Create, clear once | |
| PDF | Invoice PDF generated; no call to hosted Ninja PDF | |
| Market rates | Dashboard FX/gold loads | |
| Office settings | Save and reload per company | |
| Backup | Manual run; scoped download; `POST /api/backup/restore` → 409 | |
| Desktop | Electron login to API URL; optional Vercel remote UI | |
| Scheduler | `/var/log/oday-schedule.log` advances; `schedule:list` includes `oday:backup-run-scheduled` | |
| Operator DR | `operator-backup.sh` then `operator-restore-drill.sh` on clone DB only | |

## Regression (optional, isolated DB)

```bash
php artisan test --filter=FinancialMysqlVerificationTest
php artisan test --filter=BackupRestoreBlockedTest
cd dashboard && npm test
```