# UI shell acceptance checklist

Run before production cutover. Record date, operator, and pass/fail per row.

## Canonical UI (Vercel)

- [ ] `https://oday-os-two.vercel.app` loads login and main flows in Chrome/Safari mobile emulation.
- [ ] RTL and safe-area padding visible on narrow viewport.
- [ ] `https://oday-os-two.vercel.app/ui-deploy.json` returns `buildId` and `builtAt` after deploy.

## Windows Electron

- [ ] Packaged build opens Vercel UI (not full bundled SPA) with network available.
- [ ] Airplane mode → offline page → retry restores UI when online.
- [ ] Print PDF and backup folder IPC work from Vercel origin.
- [ ] `electron-updater` banner refers to **shell**; UI deploy banner refers to **Vercel**.
- [ ] UI reload defers when a dirty session is registered in `shellBridge`.

## Android / iOS shell

- [ ] Cold start shows splash then Vercel UI.
- [ ] Production build cannot navigate to `http://` or random hosts.
- [ ] Android back uses WebView history.
- [ ] Share/download path tested for at least one PDF or export link.
- [ ] Session survives app restart (WebView cookies/storage).

## Security

- [ ] No secrets in `VITE_*` / `EXPO_PUBLIC_*` client env samples.
- [ ] Railway CORS allows Vercel origin for API calls.
- [ ] Electron IPC rejected from non-allowlisted origins (manual spot-check optional).

## Non-regressions

- [ ] No MySQL migration or Railway topology change in this release.
- [ ] Web visual spot-check: login, dashboard, one finance screen unchanged in layout intent.