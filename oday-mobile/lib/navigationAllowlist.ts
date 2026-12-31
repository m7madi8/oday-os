import { getCanonicalUiUrl, normalizeOrigin } from '@/config/canonicalUrls';

export function allowedNavigationOrigin(url: string, stage: string) {
  const target = normalizeOrigin(url);
  if (!target) return false;
  const canonical = normalizeOrigin(getCanonicalUiUrl(stage) || '');
  if (canonical && target === canonical) return true;
  if (stage === 'development') {
    const dev = normalizeOrigin(process.env.EXPO_PUBLIC_DEV_UI_URL || 'http://127.0.0.1:5173');
    if (dev && target === dev) return true;
    return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(target);
  }
  return target === canonical;
}