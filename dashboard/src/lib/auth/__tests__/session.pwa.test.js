import { beforeEach, describe, expect, it } from 'vitest';
import { clearSession, getToken, loadSession, saveSession } from '../session';

describe('standalone PWA session', () => {
  beforeEach(async () => {
    delete window.oday;
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.matchMedia = (query) => ({
      matches: String(query).includes('standalone'),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    });
    await clearSession();
  });

  it('persists the login token across standalone relaunches', async () => {
    await saveSession({
      token: 'pwa-token',
      user: { id: 8 },
      company: { id: 3 },
    });
    expect(window.localStorage.getItem('oday.token')).toBe('pwa-token');
    expect(window.sessionStorage.getItem('oday.token')).toBeNull();
    expect(await getToken()).toBe('pwa-token');
    expect((await loadSession()).company.id).toBe(3);
  });

  it('clears both web storages on logout', async () => {
    window.sessionStorage.setItem('oday.token', 'stale');
    await saveSession({
      token: 'pwa-token',
      user: { id: 8 },
      company: { id: 3 },
    });
    await clearSession();
    expect(window.localStorage.getItem('oday.token')).toBeNull();
    expect(window.sessionStorage.getItem('oday.token')).toBeNull();
    expect(await loadSession()).toBeNull();
  });
});
