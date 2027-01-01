# Google Drive backup OAuth — configuration checklist

Laravel callback (must match Google Cloud Console **Authorized redirect URI**):

- Production: `https://oday-os-production.up.railway.app/api/backup/google/callback`
- Local API: `http://127.0.0.1:8000/api/backup/google/callback` (or your `APP_URL`)

After Google redirects, users return to **`ODAY_DASHBOARD_URL`** with `?section=backup&backup=google-connected` (see `OdayBackupController::googleCallback`). Production dashboard: `https://oday-os-two.vercel.app`.

**Shell behavior (no Google policy bypass):**

- Web browser: same-tab OAuth on `accounts.google.com`.
- Windows Electron: `oday.shell.open` → system browser (allowlist: `accounts.google.com`).
- Android shell: WebView denies Google navigation → Chrome Custom Tab via `expo-web-browser`.

State is encrypted (`BackupGoogleDriveService::signedState`); callback validates before token exchange.