# Railway trial usage verification (2–3 day demo)

During the demo, in **Workspace → Usage**:

- [ ] Total spend stays within **$5** trial grant
- [ ] App + MySQL compute minutes align with always-on demo
- [ ] Volume storage (SQL + `storage/app`) ≪ 0.5 GB unless data grew

On the app service **Metrics**:

- [ ] RAM peaks stay near **1 GB**; if PDF OOM, reduce `pm.max_children` in [`php/oday-fpm.conf`](../php/oday-fpm.conf) before upgrading plan

Disk inside container:

```bash
railway run -- du -sh /var/www/html/storage/app /var/www/html/storage/logs
```