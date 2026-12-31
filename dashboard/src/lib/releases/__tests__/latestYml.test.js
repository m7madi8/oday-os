import { describe, expect, it } from 'vitest';
import { parseInstallerSizeFromLatestYml } from '../../../../shared/releases/latestYml.js';

describe('parseInstallerSizeFromLatestYml', () => {
  it('reads installer byte size from electron-updater metadata', () => {
    const yml = `version: 1.0.6
files:
  - url: ODAY-OS-Setup.exe
    sha512: abc
    size: 85316616
path: ODAY-OS-Setup.exe
sha512: abc
size: 85316616`;
    expect(parseInstallerSizeFromLatestYml(yml)).toBe(85316616);
  });
});