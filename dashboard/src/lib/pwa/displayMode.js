/**
 * @param {Window | null} [win]
 */
export function isStandaloneDisplay(win = typeof window === 'undefined' ? null : window) {
  if (!win) return false;
  if (win.oday) return false;
  try {
    if (win.matchMedia?.('(display-mode: standalone)')?.matches) return true;
  } catch {
    /* ignore */
  }
  return Boolean(win.navigator?.standalone);
}

/**
 * @param {Navigator | null} [nav]
 */
export function isNativeShellUserAgent(nav = typeof navigator === 'undefined' ? null : navigator) {
  if (!nav) return false;
  const ua = nav.userAgent || '';
  return /Electron/i.test(ua) || /ODAYOSShell/i.test(ua);
}

/**
 * @param {{ windowObj?: Window | null, isDev?: boolean }} [options]
 */
export function shouldRegisterServiceWorker(options = {}) {
  const windowObj = options.windowObj ?? (typeof window === 'undefined' ? null : window);
  const isDev = options.isDev ?? Boolean(import.meta.env?.DEV);
  if (isDev || !windowObj) return false;
  if (windowObj.oday) return false;
  if (isNativeShellUserAgent(windowObj.navigator)) return false;
  return Boolean(windowObj.navigator?.serviceWorker);
}
