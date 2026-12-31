# Operator backup & rollback (Railway)

Application company archives are **not** full-database backups. Use operator procedures:

## Backup

1. Full dump (private MySQL, store encrypted **off** Railway):
   ```bash
   railway connect MySQL --ssh < backup-$(date -u +%Y%m%d).sql
   ```
   On Windows, prefer the ephemeral tunnel plus a local `mysqldump` pointed at the printed host/port, or run `mysqldump` from a shell on the **MySQL** service via SSH (do not use `railway run` for backups; it starts a separate container without the production volume).
2. Download `storage/app` from the **running** app instance:
   ```bash
   railway ssh -s oday-os -- tar -czf - -C /var/www/html/storage app > storage-app-backup.tar.gz
   ```
3. Store `APP_KEY`, `BACKUP_ENCRYPTION_KEY`, and secret variable **names** in a password manager (not in Git).

**Off-site automation (application layer):** In-app scheduled backups (`oday:backup-run-scheduled`) upload **company-scoped** archives to Google Drive when `drive_enabled` + OAuth are configured, or copy locally when `local_enabled`. They are **not** a substitute for operator `mysqldump` + `storage/app` tarball. Railway does not provide free automatic full-database off-platform backup without your own operator schedule or a paid add-on.

## Restore drill (clone DB name)

1. Create temporary MySQL database or separate Railway project.
2. Import `backup-*.sql` only into the drill target.
3. Restore storage tarball to a temp path; verify document SHA256 per [`docs/stabilization/DISASTER_RECOVERY_RUNBOOK.md`](../../docs/stabilization/DISASTER_RECOVERY_RUNBOOK.md).
4. `POST /api/backup/restore` remains **disabled** in app.

## Rollback

- Redeploy previous image; re-import last known-good SQL + storage; revert Vercel `VITE_ODAY_API_URL` only after your approval.