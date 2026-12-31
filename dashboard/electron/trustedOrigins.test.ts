import { describe, expect, it, vi } from 'vitest';
import { normalizeOrigin } from './canonical';
import {
  isTrustedRendererUrl,
  refreshTrustedOrigins,
  setDevServerUrl,
  setReadStoredKeyForTests,
} from './trustedOrigins';

vi.mock('electron', () => ({
  app: { isPackaged: true },
}));

setReadStoredKeyForTests((key: string) => {
  if (key === 'dashboardUrl') return 'https://oday-os-two.vercel.app';
  if (key === 'serverUrl') return 'https://oday-os-production.up.railway.app';
  return null;
});

describe('trustedOrigins', () => {
  it('includes canonical and stored origins', () => {
    const origins = refreshTrustedOrigins();
    expect(origins.has('https://oday-os-two.vercel.app')).toBe(true);
    expect(origins.has('https://oday-os-production.up.railway.app')).toBe(true);
  });

  it('trusts allowlisted https renderer', () => {
    refreshTrustedOrigins();
    expect(isTrustedRendererUrl('https://oday-os-two.vercel.app/login')).toBe(true);
    expect(isTrustedRendererUrl('https://evil.example/')).toBe(false);
  });

  it('trusts offline shell URL', () => {
    expect(isTrustedRendererUrl('oday://offline/index.html')).toBe(true);
  });

  it('trusts dev server when configured', () => {
    setDevServerUrl('http://127.0.0.1:5173');
    expect(isTrustedRendererUrl('http://127.0.0.1:5173/')).toBe(true);
  });

  it('normalizeOrigin strips path', () => {
    expect(normalizeOrigin('https://oday-os-two.vercel.app/foo')).toBe('https://oday-os-two.vercel.app');
  });
});