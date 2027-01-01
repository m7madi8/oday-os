import { describe, expect, it } from 'vitest';
import { parseGithubReleases } from '../../../../shared/releases/parseGithubReleases.js';
import { detectVisitorPlatform } from '../detectPlatform';

describe('Windows and Android download compatibility', () => {
  it('still resolves installer and APK URLs from GitHub releases', () => {
    const manifest = parseGithubReleases([
      {
        tag_name: 'v1.0.7',
        draft: false,
        prerelease: false,
        published_at: '2026-12-31T22:35:00Z',
        html_url: 'https://github.com/m7madi8/oday-os/releases/tag/v1.0.7',
        assets: [
          {
            name: 'ODAY-OS-Setup.exe',
            browser_download_url: 'https://example.com/ODAY-OS-Setup.exe',
            size: 85745112,
            state: 'uploaded',
          },
        ],
      },
      {
        tag_name: 'v1.2.0',
        draft: false,
        prerelease: false,
        published_at: '2026-12-31T23:10:00Z',
        html_url: 'https://github.com/m7madi8/oday-os/releases/tag/v1.2.0',
        assets: [
          {
            name: 'ODAY-OS-1.2.0-vc4-production.apk',
            browser_download_url: 'https://example.com/ODAY-OS-1.2.0-vc4-production.apk',
            size: 114165259,
            state: 'uploaded',
          },
        ],
      },
    ]);

    expect(manifest.windows?.downloadUrl).toContain('ODAY-OS-Setup.exe');
    expect(manifest.android?.downloadUrl).toContain('.apk');
    expect(manifest.windows?.version).toBe('1.0.7');
    expect(manifest.android?.fileName).toContain('production.apk');
  });

  it('does not steal Windows or Android visitors into the iOS option', () => {
    expect(
      detectVisitorPlatform({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Electron/33.0.0',
        platform: 'Win32',
        maxTouchPoints: 0,
      }),
    ).toBe('windows');
    expect(
      detectVisitorPlatform({
        userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
        platform: 'Linux armv8l',
        maxTouchPoints: 5,
      }),
    ).toBe('android');
  });
});
