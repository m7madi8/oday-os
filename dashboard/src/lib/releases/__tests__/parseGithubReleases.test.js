import { describe, expect, it } from 'vitest';
import {
  parseGithubReleases,
  versionFromTag,
} from '../../../../shared/releases/parseGithubReleases.js';

describe('parseGithubReleases', () => {
  it('picks the newest stable Windows installer and independent Android apk', () => {
    const manifest = parseGithubReleases([
      {
        tag_name: 'v2.0.0',
        draft: false,
        prerelease: true,
        html_url: 'https://github.com/m7madi8/oday-os/releases/tag/v2.0.0',
        assets: [
          {
            name: 'ODAY-OS-Setup.exe',
            browser_download_url: 'https://example.com/beta.exe',
            size: 1,
            state: 'uploaded',
          },
        ],
      },
      {
        tag_name: 'v1.0.5',
        draft: false,
        prerelease: false,
        published_at: '2026-12-02T18:54:07Z',
        html_url: 'https://github.com/m7madi8/oday-os/releases/tag/v1.0.5',
        assets: [
          {
            name: 'ODAY-OS-Setup.exe',
            browser_download_url: 'https://example.com/setup.exe',
            size: 85238101,
            state: 'uploaded',
          },
        ],
      },
      {
        tag_name: 'v1.0.0-mobile',
        draft: false,
        prerelease: false,
        published_at: '2026-11-01T10:00:00Z',
        html_url: 'https://github.com/m7madi8/oday-os/releases/tag/v1.0.0-mobile',
        assets: [
          {
            name: 'ODAY-OS.apk',
            browser_download_url: 'https://example.com/app.apk',
            size: 42000000,
            state: 'uploaded',
          },
        ],
      },
    ]);

    expect(versionFromTag('v1.0.5')).toBe('1.0.5');
    expect(manifest.windows?.version).toBe('1.0.5');
    expect(manifest.windows?.downloadUrl).toContain('setup.exe');
    expect(manifest.android?.version).toBe('1.0.0-mobile');
    expect(manifest.android?.fileName).toBe('ODAY-OS.apk');
  });

  it('returns null android when no apk asset exists', () => {
    const manifest = parseGithubReleases([
      {
        tag_name: 'v1.0.4',
        draft: false,
        prerelease: false,
        html_url: 'https://example.com',
        assets: [
          {
            name: 'ODAY-OS-Setup.exe',
            browser_download_url: 'https://example.com/setup.exe',
            size: 100,
            state: 'uploaded',
          },
        ],
      },
    ]);
    expect(manifest.android).toBeNull();
  });
});