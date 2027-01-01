import { describe, expect, it } from 'vitest';
import { isSensitiveRequest, shouldCacheAsset, shouldHandleFetch } from '../cachePolicy';

const ORIGIN = 'https://oday-os-two.vercel.app';

describe('PWA cache policy', () => {
  it('never caches authenticated or API traffic', () => {
    expect(
      isSensitiveRequest(`${ORIGIN}/api/v1/invoices`, {
        pageOrigin: ORIGIN,
        headers: { 'X-API-TOKEN': 'secret' },
      }),
    ).toBe(true);
    expect(
      isSensitiveRequest('https://oday-os-production.up.railway.app/api/v1/invoices', {
        pageOrigin: ORIGIN,
      }),
    ).toBe(true);
    expect(isSensitiveRequest(`${ORIGIN}/api/releases`, { pageOrigin: ORIGIN })).toBe(true);
    expect(isSensitiveRequest(`${ORIGIN}/ui-deploy.json`, { pageOrigin: ORIGIN })).toBe(true);
    expect(
      isSensitiveRequest(`${ORIGIN}/`, { pageOrigin: ORIGIN, mode: 'navigate', destination: 'document' }),
    ).toBe(true);
    expect(shouldHandleFetch(`${ORIGIN}/api/v1/payments`, { pageOrigin: ORIGIN })).toBe(false);
  });

  it('allows only public hashed UI assets and brand icons', () => {
    expect(shouldCacheAsset(`${ORIGIN}/assets/index-abc123.js`, ORIGIN)).toBe(true);
    expect(shouldCacheAsset(`${ORIGIN}/icons/icon-192.png`, ORIGIN)).toBe(true);
    expect(shouldCacheAsset(`${ORIGIN}/apple-touch-icon.png`, ORIGIN)).toBe(true);
    expect(shouldCacheAsset(`${ORIGIN}/manifest.webmanifest`, ORIGIN)).toBe(false);
    expect(shouldCacheAsset(`${ORIGIN}/offline/index.html`, ORIGIN)).toBe(false);
    expect(shouldHandleFetch(`${ORIGIN}/assets/index-abc123.css`, { pageOrigin: ORIGIN })).toBe(true);
  });
});
