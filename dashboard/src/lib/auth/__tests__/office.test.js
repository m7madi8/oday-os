import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  isOfficeLogin,
  tryLocalOfficeSession,
  isLocalToken,
  isLocalOfficeLoginEnabled,
} from '../office';

describe('office local login gate', () => {
  const previousFlag = import.meta.env.VITE_ODAY_LOCAL_LOGIN;

  afterEach(() => {
    import.meta.env.VITE_ODAY_LOCAL_LOGIN = previousFlag;
    vi.unstubAllEnvs();
  });

  it('allows oday/oday only when VITE_ODAY_LOCAL_LOGIN is true', () => {
    import.meta.env.VITE_ODAY_LOCAL_LOGIN = 'true';
    expect(isLocalOfficeLoginEnabled()).toBe(true);
    expect(isOfficeLogin('oday', 'oday')).toBe(true);
    expect(tryLocalOfficeSession('oday', 'oday')?.token).toBe('local:oday');
  });

  it('blocks demo login when flag is not set', () => {
    import.meta.env.VITE_ODAY_LOCAL_LOGIN = '';
    expect(isLocalOfficeLoginEnabled()).toBe(false);
    expect(isOfficeLogin('oday', 'oday')).toBe(false);
    expect(tryLocalOfficeSession('oday', 'oday')).toBe(null);
  });

  it('never accepts demo credentials in a production build', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_ODAY_LOCAL_LOGIN', 'true');
    expect(tryLocalOfficeSession('oday', 'oday')).toBe(null);
  });

  it('detects local tokens', () => {
    expect(isLocalToken('local:oday')).toBe(true);
    expect(isLocalToken('abc')).toBe(false);
  });
});
