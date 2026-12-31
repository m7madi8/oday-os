# Vercel, shells, and API wiring (single UI source)

Production **canonical UI**: `https://oday-os-two.vercel.app`  
Production **API**: `https://oday-os-production.up.railway.app`

Web (Vercel), Windows (Electron), Android, and iOS (Expo WebView shell) load the **same** Vercel application. Native installers update only the **shell**; UI changes ship via Vercel deploy + safe reload.

| Environment | Web | Electron | Mobile shell |
|-------------|-----|----------|--------------|
| **Production** | Vercel build | `ODAY_CANONICAL_UI_URL` → Vercel | `EXPO_PUBLIC_CANONICAL_UI_URL` → Vercel |
| **Preview** | Vercel preview URL | Optional `ODAY_UI_PREVIEW_ORIGIN` | Preview EAS env vars |
| **Development** | `npm run dev` :5173 | `VITE_DEV_SERVER_URL` | Expo dev + LAN URL allowlist |

## Vercel (React dashboard)

1. Project **Root Directory**: `dashboard`
2. **Environment variables** (Production):

   | Name | Example |
   |------|---------|
   | `VITE_ODAY_API_URL` | `https://oday-os-production.up.railway.app` |
   | `VITE_ODAY_CANONICAL_UI_URL` | `https://oday-os-two.vercel.app` (optional; defaults baked in) |

3. **Never** set `VITE_ODAY_LOCAL_LOGIN`, `VITE_ODAY_TOKEN`, or `ODAY_DASHBOARD_TOKEN` on Vercel.
4. Each build emits `/ui-deploy.json` (`buildId`, `builtAt`) for shell UI refresh detection.
5. Config: [`dashboard/vercel.json`](../../dashboard/vercel.json), [`dashboard/.env.production.example`](../../dashboard/.env.production.example)

Railway must list Vercel in `ODAY_CORS_ORIGINS` (`ODAY_DASHBOARD_URL` should match Vercel).

## Electron (Windows)

- Packaged apps load **Vercel** by default (`dashboard/electron/canonical.ts`).
- Stored `dashboardUrl` overrides when allowlisted and reachable.
- **No** silent fallback to bundled SPA; offline page + retry. Break-glass: `ODAY_ALLOW_BUNDLED_UI=1`.
- API: seeded from Vercel `VITE_ODAY_API_URL` into encrypted desktop store on first run.
- Shell updates: GitHub / `https://<api>/desktop-updates/` (installer only).

Build:

```bash
cd dashboard
set ODAY_CANONICAL_UI_URL=https://oday-os-two.vercel.app
npm run desktop:dist
```

## Mobile (Android / iOS)

- WebView shell loads `EXPO_PUBLIC_CANONICAL_UI_URL` (production default: same Vercel URL).
- `EXPO_PUBLIC_API_URL` = Railway HTTPS (public; not a secret). Session lives in WebView storage like the browser.
- EAS **production** builds update the shell; UI follows Vercel via reload policy + `ui-deploy.json`.
- See [`docs/architecture/SINGLE_UI_SHELL.md`](../architecture/SINGLE_UI_SHELL.md).

## Shared constants (code)

- Web: [`dashboard/src/lib/canonicalUrls.js`](../../dashboard/src/lib/canonicalUrls.js)
- Electron main: [`dashboard/electron/canonical.ts`](../../dashboard/electron/canonical.ts)
- Mobile: [`oday-mobile/config/canonicalUrls.ts`](../../oday-mobile/config/canonicalUrls.ts)