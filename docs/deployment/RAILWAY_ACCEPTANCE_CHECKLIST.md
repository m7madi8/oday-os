# Railway acceptance checklist

Run after deploy with migrated data. **Do not** change Vercel production until you approve cutover.

- [ ] Trial credits visible; spend &lt; $5 during demo ([`deploy/railway/scripts/usage-checklist.md`](../../deploy/railway/scripts/usage-checklist.md))
- [ ] `smoke-test.sh` passes (health, CORS allow/deny, restore 403 without auth or 409 when authenticated but disabled)
- [ ] `APP_KEY` matches source; login via `/api/oday/mobile/login`
- [ ] DB integrity SQL counts match expectations ([`verify-db-integrity.sql`](../../deploy/railway/scripts/verify-db-integrity.sql))
- [ ] `storage/app` documents open; amounts unchanged vs local sample
- [ ] PDF: `verify-pdf-memory.sh` + one invoice PDF in UI
- [ ] Scheduler: logs show `schedule:work`; `oday:backup-run-scheduled` within 15 min
- [ ] No duplicate cron (no Railway cron + no extra worker)
- [ ] MySQL TCP proxy **off** after migration
- [ ] Operator backup taken ([`operator-backup.md`](../../deploy/railway/operator-backup.md))
- [ ] Electron + Vercel pointed at Railway URL (when approved)