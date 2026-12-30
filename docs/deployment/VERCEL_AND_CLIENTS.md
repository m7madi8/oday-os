# Vercel, Electron, and API wiring

## Vercel (React dashboard)

1. Project **Root Directory**: `dashboard`
2. **Environment variables** (set only when you approve cutover to Railway):

   | Name | Example |
   |------|---------|
   | `VITE_ODAY_API_URL` | `https://<your-app>.up.railway.app` |

3. **Never** set `VITE_ODAY_LOCAL_LOGIN`, `VITE_ODAY_TOKEN`, or `ODAY_DASHBOARD_TOKEN` on Vercel.
4. Config: [`dashboard/vercel.json`](../../dashboard/vercel.json), [`dashboard/.env.production.example`](../../dashboard/.env.production.example)

Railway API must list Vercel in `ODAY_CORS_ORIGINS` (and inherits `ODAY_DASHBOARD_URL` if set).

## Electron (Windows)

- Login screen: **Railway HTTPS API origin** (encrypted in desktop store).
- Bundled UI (`oday://`): allowed via `ODAY_CORS_ALLOW_ODAY_SCHEME=true` on API.
- Optional remote UI: `dashboardUrl` = `https://oday-os-two.vercel.app`
- Desktop updates: `https://<api>/desktop-updates/`

## Mobile (later)

`EXPO_PUBLIC_API_URL` = same Railway HTTPS origin before production EAS build.