import { isDesktop } from '../desktop';
import { isMobileWebShell, isTrustedOAuthAuthorizationUrl } from './trustedOAuthUrls';

/**
 * Open a Google OAuth authorization URL outside embedded WebViews (Electron / Android shell).
 * Plain browser: same-tab navigation (Google policy–compliant).
 *
 * @param {string} url
 * @returns {Promise<'desktop-external' | 'mobile-external' | 'web'>}
 */
export async function openAuthorizationUrl(url) {
  if (!isTrustedOAuthAuthorizationUrl(url)) {
    throw new Error('رابط التفويض غير موثوق.');
  }

  if (isDesktop()) {
    const openExternal = window.oday?.shell?.open;
    if (typeof openExternal === 'function') {
      const ok = await openExternal(url);
      if (ok) return 'desktop-external';
    }
  }

  if (isMobileWebShell()) {
    // RN WebView should intercept this navigation and open the system browser (Chrome).
    window.location.assign(url);
    return 'mobile-external';
  }

  window.location.assign(url);
  return 'web';
}