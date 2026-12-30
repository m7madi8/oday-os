# Operator backup & rollback (Railway)

Application company archives are **not** full-database backups. Use operator procedures:

## Backup

1. `railway connect MySQL > backup-$(date -u +%Y%m%d).sql` (store encrypted off Railway).
2. Download storage:
   ```bash
   railway run -- tar -czf - -C /var/www/html/storage app > storage-app-backup.tar.gz
   ```
3. Store `APP_KEY` and secret variable names in a password manager (not in Git).

## Restore drill (clone DB name)

1. Create temporary MySQL database or separate Railway project.
2. Import `backup-*.sql` only into the drill target.
3. Restore storage tarball to a temp path; verify document SHA256 per [`docs/stabilization/DISASTER_RECOVERY_RUNBOOK.md`](../../docs/stabilization/DISASTER_RECOVERY_RUNBOOK.md).
4. `POST /api/backup/restore` remains **disabled** in app.

## Rollback

- Redeploy previous image; re-import last known-good SQL + storage; revert Vercel `VITE_ODAY_API_URL` only after your approval.