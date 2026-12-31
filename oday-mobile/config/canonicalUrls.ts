export const PRODUCTION_CANONICAL_UI_URL = 'https://oday-os-two.vercel.app';
export const PRODUCTION_API_URL = 'https://oday-os-production.up.railway.app';

export function normalizeOrigin(url: string) {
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

export function getCanonicalUiUrl(stage: string) {
  const fromEnv = String(process.env.EXPO_PUBLIC_CANONICAL_UI_URL || '').trim().replace(/\/+$/, '');
  if (fromEnv) return fromEnv.includes('://') ? fromEnv : `https://${fromEnv}`;
  if (stage === 'production') return PRODUCTION_CANONICAL_UI_URL;
  return '';
}