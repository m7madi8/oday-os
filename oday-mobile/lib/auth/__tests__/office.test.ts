import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  isOfficeLogin,
  tryLocalOfficeSession,
  isLocalOfficeLoginEnabled,
  isLocalToken,
} from '../office';

describe('mobile office local login gate', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.EXPO_PUBLIC_ODAY_LOCAL_LOGIN;
  });

  it('blocks demo login when __DEV__ is false', () => {
    vi.stubGlobal('__DEV__', false);
    process.env.EXPO_PUBLIC_ODAY_LOCAL_LOGIN = 'true';
    expect(isLocalOfficeLoginEnabled()).toBe(false);
    expect(isOfficeLogin('oday', 'oday')).toBe(false);
    expect(tryLocalOfficeSession('oday', 'oday')).toBe(null);
  });

  it('blocks oday/oday when local login flag is off', () => {
    vi.stubGlobal('__DEV__', true);
    delete process.env.EXPO_PUBLIC_ODAY_LOCAL_LOGIN;
    expect(isLocalOfficeLoginEnabled()).toBe(false);
    expect(isOfficeLogin('oday', 'oday')).toBe(false);
  });

  it('allows oday/oday only when EXPO_PUBLIC_ODAY_LOCAL_LOGIN is true', () => {
    vi.stubGlobal('__DEV__', true);
    process.env.EXPO_PUBLIC_ODAY_LOCAL_LOGIN = 'true';
    expect(isLocalOfficeLoginEnabled()).toBe(true);
    expect(isOfficeLogin('oday', 'oday')).toBe(true);
    expect(tryLocalOfficeSession('oday', 'oday')?.token).toBe('local:oday');
  });

  it('detects local tokens', () => {
    expect(isLocalToken('local:oday')).toBe(true);
    expect(isLocalToken('token')).toBe(false);
  });
});
