const AUTH_HEADERS = ['authorization', 'x-api-token', 'cookie'];

const SENSITIVE_PATH_PREFIXES = ['/api/'];
const SENSITIVE_PATH_EXACT = new Set(['/ui-deploy.json', '/sw.js']);
const SENSITIVE_PATH_INCLUDES = ['releases'];

/**
 * Never cache authenticated, financial, or API traffic.
 * @param {string | URL} url
 * @param {{ method?: string, headers?: Headers | Record<string, string> | null, mode?: string, destination?: string, pageOrigin?: string }} [request]
 */
export function isSensitiveRequest(url, request = {}) {
  const method = String(request.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') return true;

  let parsed;
  try {
    parsed = url instanceof URL ? url : new URL(String(url), request.pageOrigin || 'https://oday-os-two.vercel.app');
  } catch {
    return true;
  }

  const pageOrigin = request.pageOrigin || (typeof self !== 'undefined' ? self.location?.origin : '');
  if (pageOrigin && parsed.origin !== pageOrigin) return true;

  if (request.mode === 'navigate' || request.destination === 'document') return true;

  const headers = request.headers;
  if (headers) {
    const get = typeof headers.get === 'function' ? (name) => headers.get(name) : (name) => headers[name] ?? headers[name.toLowerCase()];
    if (AUTH_HEADERS.some((name) => Boolean(get(name) || get(name.toUpperCase())))) return true;
  }

  const path = parsed.pathname || '/';
  if (SENSITIVE_PATH_EXACT.has(path)) return true;
  if (SENSITIVE_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))) return true;
  if (SENSITIVE_PATH_INCLUDES.some((part) => path.toLowerCase().includes(part))) return true;
  return false;
}

/**
 * Only hashed UI assets and public brand icons may be cached.
 * @param {string | URL} url
 * @param {string} [pageOrigin]
 */
export function shouldCacheAsset(url, pageOrigin) {
  let parsed;
  try {
    parsed = url instanceof URL ? url : new URL(String(url), pageOrigin || 'https://oday-os-two.vercel.app');
  } catch {
    return false;
  }
  if (pageOrigin && parsed.origin !== pageOrigin) return false;
  const path = parsed.pathname || '';
  if (path.startsWith('/assets/')) return true;
  if (path.startsWith('/icons/')) return true;
  return /^\/(apple-touch-icon.*|favicon\.png|oday-logo\.png)$/.test(path);
}

export function shouldHandleFetch(url, request = {}) {
  if (isSensitiveRequest(url, request)) return false;
  return shouldCacheAsset(url, request.pageOrigin);
}
