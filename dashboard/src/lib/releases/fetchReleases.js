import { PRODUCTION_CANONICAL_UI_URL } from '../canonicalUrls';

const FALLBACK_URL = '/releases-fallback.json';
const API_URL = '/api/releases';

/**
 * @typedef {import('../../../shared/releases/types.js').ReleaseManifest} ReleaseManifest
 */

/**
 * @param {object} raw
 * @returns {ReleaseManifest}
 */
function normalizeManifest(raw) {
  const webUrl =
    raw?.platforms?.web?.url ||
    (import.meta.env.PROD ? PRODUCTION_CANONICAL_UI_URL : '/') ||
    '/';

  return {
    fetchedAt: raw.fetchedAt || raw.generatedAt || new Date().toISOString(),
    source: raw.source === 'github' ? 'github' : 'fallback',
    platforms: {
      windows: raw.platforms?.windows ?? null,
      android: raw.platforms?.android ?? null,
      web: { url: webUrl.endsWith('/') ? webUrl : `${webUrl}/` },
    },
  };
}

/**
 * @returns {Promise<ReleaseManifest>}
 */
export async function fetchReleaseManifest() {
  const errors = [];

  try {
    const response = await fetch(API_URL, { cache: 'no-store' });
    if (response.ok) {
      return normalizeManifest(await response.json());
    }
    errors.push(`api:${response.status}`);
  } catch (err) {
    errors.push(String(err?.message || 'api_failed'));
  }

  try {
    const response = await fetch(FALLBACK_URL, { cache: 'no-store' });
    if (response.ok) {
      return normalizeManifest(await response.json());
    }
    errors.push(`fallback:${response.status}`);
  } catch (err) {
    errors.push(String(err?.message || 'fallback_failed'));
  }

  throw new Error(errors.join('; ') || 'releases_unavailable');
}