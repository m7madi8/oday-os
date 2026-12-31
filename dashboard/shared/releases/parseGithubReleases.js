const WIN_EXE = /^ODAY-OS-Setup\.exe$/i;
const ANDROID_APK = /\.apk$/i;

/**
 * @param {string} tag
 * @returns {string}
 */
export function versionFromTag(tag) {
  const raw = String(tag || '').trim();
  return raw.startsWith('v') ? raw.slice(1) : raw;
}

/**
 * @param {import('./types.js').GithubRelease[]} releases
 * @returns {import('./types.js').ReleaseManifest['platforms']}
 */
export function parseGithubReleases(releases) {
  /** @type {import('./types.js').WindowsRelease | null} */
  let windows = null;
  /** @type {import('./types.js').AndroidRelease | null} */
  let android = null;

  const sorted = [...(releases || [])].filter((r) => r && !r.draft && !r.prerelease);

  for (const release of sorted) {
    const assets = release.assets || [];
    if (!windows) {
      const exe = assets.find((a) => WIN_EXE.test(a.name) && a.state === 'uploaded');
      if (exe?.browser_download_url) {
        windows = {
          version: versionFromTag(release.tag_name),
          tag: release.tag_name,
          fileName: exe.name,
          downloadUrl: exe.browser_download_url,
          sizeBytes: exe.size,
          architecture: 'x64',
          publishedAt: release.published_at || release.created_at,
          releasePageUrl: release.html_url,
        };
      }
    }
    if (!android) {
      const apk = assets.find(
        (a) => ANDROID_APK.test(a.name) && a.state === 'uploaded' && !/debug/i.test(a.name),
      );
      if (apk?.browser_download_url) {
        android = {
          version: versionFromTag(release.tag_name),
          tag: release.tag_name,
          fileName: apk.name,
          downloadUrl: apk.browser_download_url,
          sizeBytes: apk.size,
          publishedAt: release.published_at || release.created_at,
          releasePageUrl: release.html_url,
        };
      }
    }
    if (windows && android) break;
  }

  return { windows, android };
}