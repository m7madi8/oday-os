/** Public production defaults (not secrets). Overrides via build env only. */
export const PRODUCTION_CANONICAL_UI_URL = 'https://oday-os-two.vercel.app';
export const PRODUCTION_API_URL = 'https://oday-os-production.up.railway.app';

export function normalizeOrigin(url) {
  const trimmed = String(url || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export function getCanonicalUiOrigin() {
  const fromEnv = normalizeOrigin(import.meta.env.VITE_ODAY_CANONICAL_UI_URL || '');
  if (fromEnv) return fromEnv;
  if (import.meta.env.PROD) return normalizeOrigin(PRODUCTION_CANONICAL_UI_URL);
  return '';
}

export function isCanonicalUiOrigin(origin) {
  const canonical = getCanonicalUiOrigin();
  if (!canonical || !origin) return false;
  return normalizeOrigin(origin) === canonical;
}