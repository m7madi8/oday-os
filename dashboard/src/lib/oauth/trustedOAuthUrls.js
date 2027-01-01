const GOOGLE_OAUTH_HOSTS = new Set(['accounts.google.com', 'oauth2.googleapis.com']);

/**
 * @param {string} url
 */
export function isTrustedOAuthAuthorizationUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return false;
    return GOOGLE_OAUTH_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

export function isMobileWebShell() {
  if (typeof navigator === 'undefined') return false;
  return /ODAYOSShell/i.test(navigator.userAgent || '');
}