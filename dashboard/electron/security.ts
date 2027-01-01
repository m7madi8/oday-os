import { session, shell, type BrowserWindow } from 'electron';
import { app } from 'electron';
import { getTrustedOrigins, isTrustedRendererUrl, refreshTrustedOrigins } from './trustedOrigins';
import { normalizeOrigin } from './canonical';

export { assertIpcTrusted, refreshTrustedOrigins, getTrustedOrigins, isTrustedRendererUrl } from './trustedOrigins';

const ALLOWED_EXTERNAL_SCHEMES = new Set(['https:', 'http:', 'mailto:', 'tel:']);

/** System-browser OAuth (Google blocks embedded WebViews). */
const OAUTH_EXTERNAL_HOSTS = new Set(['accounts.google.com', 'oauth2.googleapis.com']);

export function isExternalUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return ALLOWED_EXTERNAL_SCHEMES.has(parsed.protocol);
  } catch {
    return false;
  }
}

function originOf(url: string) {
  return normalizeOrigin(url) || '';
}

function isLocalDevHttp(url: string) {
  if (app.isPackaged) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname);
  } catch {
    return false;
  }
}

export function isNavigationAllowed(url: string, devServerUrl?: string) {
  if (!url) return false;
  if (devServerUrl && url.startsWith(devServerUrl)) return true;
  if (url.startsWith('oday://offline')) return true;
  if (url.startsWith('oday://') || url.startsWith('file://')) {
    return isTrustedRendererUrl(url);
  }
  if (isLocalDevHttp(url)) return true;
  if (app.isPackaged) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:') return false;
    } catch {
      return false;
    }
  }
  return isTrustedRendererUrl(url);
}

export function allowedRemoteOriginsForWindow() {
  refreshTrustedOrigins();
  return getTrustedOrigins();
}

export function applyWindowSecurity(
  win: BrowserWindow,
  devServerUrl?: string,
  _remoteOrigins?: Set<string>,
) {
  refreshTrustedOrigins();

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!isNavigationAllowed(url, devServerUrl)) {
      event.preventDefault();
      if (isExternalUrl(url)) {
        void shell.openExternal(url);
      }
    }
  });

  win.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });
}

export function hardenSession() {
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
    callback(false);
  });
}

export function isShellOpenUrlAllowed(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'mailto:' || parsed.protocol === 'tel:') return true;
    if (parsed.protocol === 'https:' && OAUTH_EXTERNAL_HOSTS.has(parsed.hostname)) return true;
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (app.isPackaged && parsed.protocol !== 'https:') return false;
    if (isLocalDevHttp(url)) return true;
    return getTrustedOrigins().has(parsed.origin);
  } catch {
    return false;
  }
}