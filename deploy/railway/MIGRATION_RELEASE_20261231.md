# Railway migration batch — smart backup (2026-12-31)

**Apply only after approval.** Safe with `php artisan migrate --force` (additive).

| Migration | Purpose |
|-----------|---------|
| `2026_12_31_120000_oday_smart_backup` | Smart backup settings + run tiers |
| `2026_12_31_220000_oday_backup_server_staging` | `missed_recovery_points` JSON on `backup_settings` |

**Verify**

```bash
php artisan migrate:status | rg 2026_12_31
```

**Rollback (clone only)**

```bash
php artisan migrate:rollback --step=2
```

Production rollback: prefer forward-fix; columns are nullable/non-breaking.