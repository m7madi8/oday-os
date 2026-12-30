# Railway dashboard settings (ODAY API service)

## Build

| Setting | Value |
|---------|--------|
| **Builder** | **Dockerfile** (not Nixpacks/Railpack auto) |
| **Dockerfile path** | `deploy/railway/Dockerfile` |
| **Root directory** | `/` (repository root) |
| **Config file** | `railway.toml` at repo root |

If the build log shows `npm install`, the service is **not** using the Dockerfile — fix the builder in Settings → Build.

Local image test (Docker Desktop running):

```bash
docker build -f deploy/railway/Dockerfile -t oday-os-api .
```

## Deploy

| Setting | Value |
|---------|--------|
| Health check path | `/api/oday/mobile/health` |
| Volume mount | `/var/www/html/storage` |
| Replicas | `1` |

## Variables

Copy from [`env.template`](env.template). Required highlights:

- `APP_KEY` — same as local (migration); never regenerate
- `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` — reference `${{MySQL.*}}`
- `APP_URL` — `https://${{RAILWAY_PUBLIC_DOMAIN}}`
- `ODAY_CORS_ORIGINS` — `https://oday-os-two.vercel.app`
- `TRUSTED_PROXIES` — `*`
- `PDF_GENERATOR` — `snappdf`
- `INTERNAL_QUEUE_ENABLED` — `false`
- `ODAY_RUN_MIGRATIONS_ON_BOOT` — `false` until after SQL import

## MySQL

- **No** public networking in normal operation
- Import via `railway connect MySQL` only