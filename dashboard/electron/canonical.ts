export const PRODUCTION_CANONICAL_UI_URL = 'https://oday-os-two.vercel.app';
export const PRODUCTION_API_URL = 'https://oday-os-production.up.railway.app';

export function stripSlash(value: string) {
  return value.replace(/\/+$/, '');
}

export function normalizeOrigin(url: string) {
  const trimmed = stripSlash(String(url || '').trim());
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed.includes('://') ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export function readCanonicalUiUrl() {
  const fromEnv = stripSlash(String(process.env.ODAY_CANONICAL_UI_URL || '').trim());
  if (fromEnv) return fromEnv.includes('://') ? fromEnv : `https://${fromEnv}`;
  return PRODUCTION_CANONICAL_UI_URL;
}

export function readUiPreviewOrigin() {
  return normalizeOrigin(process.env.ODAY_UI_PREVIEW_ORIGIN || '');
}

export function allowBundledUiFallback() {
  return String(process.env.ODAY_ALLOW_BUNDLED_UI || '').trim() === '1';
}