import { describe, expect, it } from 'vitest';
import { isRemoteApkNewer } from './androidApkVersionCompare';

describe('isRemoteApkNewer', () => {
  it('prefers versionCode over semver', () => {
    expect(isRemoteApkNewer(3, 4, '1.1.0', '1.1.0')).toBe(true);
    expect(isRemoteApkNewer(4, 3, '1.2.0', '1.1.0')).toBe(false);
  });

  it('falls back to semver when versionCode missing', () => {
    expect(isRemoteApkNewer(0, 0, '1.1.0', '1.2.0')).toBe(true);
    expect(isRemoteApkNewer(0, 0, '1.2.0', '1.1.0')).toBe(false);
  });
});