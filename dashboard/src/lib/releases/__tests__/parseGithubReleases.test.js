import { describe, expect, it } from 'vitest';
import {
  androidVersionFromAsset,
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

  it('reads Android semver from APK filename and allows prerelease-only mobile drops', () => {
    expect(androidVersionFromAsset('ODAY-OS-1.1.0-production.apk', 'v9.9.9')).toBe('1.1.0');
    const manifest = parseGithubReleases([
      {
        tag_name: 'v1.0.6',
        draft: false,
        prerelease: false,
        published_at: '2026-12-31T19:00:00Z',
        html_url: 'https://example.com/v1.0.6',
        assets: [
          {
            name: 'ODAY-OS-Setup.exe',
            browser_download_url: 'https://example.com/setup.exe',
            size: 85316616,
            state: 'uploaded',
          },
        ],
      },
      {
        tag_name: 'v1.1.0',
        draft: false,
        prerelease: true,
        published_at: '2026-12-31T20:00:00Z',
        html_url: 'https://example.com/v1.1.0',
        assets: [
          {
            name: 'ODAY-OS-1.1.0-production.apk',
            browser_download_url: 'https://example.com/app.apk',
            size: 114117011,
            state: 'uploaded',
          },
        ],
      },
    ]);
    expect(manifest.windows?.version).toBe('1.0.6');
    expect(manifest.android?.version).toBe('1.1.0');
    expect(manifest.android?.fileName).toBe('ODAY-OS-1.1.0-production.apk');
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

  it('selects the highest Windows semver and Android versionCode instead of list order', () => {
    const manifest = parseGithubReleases([
      {
        tag_name: 'v1.0.7',
        draft: false,
        prerelease: false,
        html_url: 'https://example.com/v1.0.7',
        assets: [
          {
            name: 'ODAY-OS-Setup.exe',
            browser_download_url: 'https://example.com/old.exe',
            size: 10,
            state: 'uploaded',
          },
        ],
      },
      {
        tag_name: 'v1.2.0',
        draft: false,
        prerelease: false,
        html_url: 'https://example.com/v1.2.0',
        assets: [
          {
            name: 'ODAY-OS-Setup.exe',
            browser_download_url: 'https://example.com/win-120.exe',
            size: 20,
            state: 'uploaded',
          },
          {
            name: 'latest.yml',
            browser_download_url: 'https://example.com/latest.yml',
            size: 2,
            state: 'uploaded',
          },
          {
            name: 'ODAY-OS-1.2.0-vc4-production.apk',
            browser_download_url: 'https://example.com/app-120.apk',
            size: 30,
            state: 'uploaded',
          },
        ],
      },
      {
        tag_name: 'v1.1.0',
        draft: false,
        prerelease: false,
        html_url: 'https://example.com/v1.1.0',
        assets: [
          {
            name: 'ODAY-OS-1.1.0-vc3-production.apk',
            browser_download_url: 'https://example.com/app-110.apk',
            size: 25,
            state: 'uploaded',
          },
        ],
      },
    ]);
    expect(manifest.windows?.version).toBe('1.2.0');
    expect(manifest.windows?.downloadUrl).toContain('win-120.exe');
    expect(manifest.android?.versionCode).toBe(4);
    expect(manifest.android?.fileName).toContain('1.2.0');
  });
});

describe('platform-scoped releases', () => {
  it('never selects a foreign-platform asset even if its version is higher', () => {
    const asset = (name) => ({name, browser_download_url: 'https://example.com/'+name, size: 100, state: 'uploaded'});
    const release = (tag_name, assets) => ({tag_name, draft: false, prerelease: false, html_url: 'https://example.com/'+tag_name, assets});
    const manifest = parseGithubReleases([
      release('android-v9.0.0', [asset('ODAY-OS-Setup.exe'), asset('latest.yml'), asset('ODAY-OS-9.0.0-vc5-production.apk')]),
      release('desktop-v1.2.1', [asset('ODAY-OS-Setup.exe'), asset('latest.yml'), asset('ODAY-OS-99.0.0-vc999-production.apk')]),
      release('v1.2.0', [asset('ODAY-OS-Setup.exe'), asset('latest.yml'), asset('ODAY-OS-1.2.0-vc4-production.apk')]),
    ]);
    expect(manifest.windows.tag).toBe('desktop-v1.2.1');
    expect(manifest.windows.version).toBe('1.2.1');
    expect(manifest.android.tag).toBe('android-v9.0.0');
    expect(manifest.android.versionCode).toBe(5);
    expect(versionFromTag('android-v9.0.0')).toBe('9.0.0');
  });
});
