# Single UI shell architecture

## Model

| Tier | Host | Updates |
|------|------|---------|
| **UI** | Vercel `https://oday-os-two.vercel.app` | Every deploy; `/ui-deploy.json` + safe reload |
| **API** | Railway `https://oday-os-production.up.railway.app` | Backend releases (unchanged) |
| **Windows shell** | Electron installer | GitHub / `desktop-updates` |
| **Mobile shell** | EAS APK/IPA | Store / internal builds only |

## Clients

- **Browser**: loads Vercel directly.
- **Electron**: `loadURL(Vercel)`; offline page if unreachable; IPC gated by origin allowlist.
- **Mobile**: Expo app with `react-native-webview` → same Vercel URL.

## UI refresh

- Build emits `ui-deploy.json` with `buildId`.
- Clients poll and call `getUiReloadConsent()` (`shellBridge.js`) before reload.
- Electron shell updates (installer) are separate from UI refresh.

## Acceptance

See [`docs/deployment/UI_SHELL_ACCEPTANCE.md`](../deployment/UI_SHELL_ACCEPTANCE.md).