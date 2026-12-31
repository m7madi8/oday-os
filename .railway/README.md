# Railway IaC (approval required)

Generated migration target: `.railway/railway.ts` per [`docs/deployment/RAILWAY_IAC_MIGRATION_PLAN.md`](../docs/deployment/RAILWAY_IAC_MIGRATION_PLAN.md).

**Do not run `railway config migrate cutover` or apply IaC without explicit operator approval.**

Validate locally (read-only):

```bash
railway status
railway service list
```

After the IaC file is authored and reviewed, dry-run against project `desirable-presence` in a non-production workspace first.