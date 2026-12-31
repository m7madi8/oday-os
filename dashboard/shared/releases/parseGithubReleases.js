const WIN_EXE = /^ODAY-OS-Setup\.exe$/i;
const ANDROID_APK = /\.apk$/i;
const ANDROID_VERSION_IN_NAME = /ODAY-OS-(\d+\.\d+\.\d+)/i;
const ANDROID_VC_IN_NAME = /-vc(\d+)(?:-|\.)/i;

/**
 * @param {string} tag
 * @returns {string}
 */
export function versionFromTag(tag) {
  const raw = String(tag || '').trim();
  return raw.startsWith('v') ? raw.slice(1) : raw;
}

/**
 * Prefer the semantic version embedded in official APK names.
 * @param {string} fileName
 * @param {string} tag
 */
export function androidVersionFromAsset(fileName, tag) {
  const match = String(fileName || '').match(ANDROID_VERSION_IN_NAME);
  if (match?.[1]) return match[1];
  return versionFromTag(tag);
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

  const stable = [...(releases || [])].filter((r) => r && !r.draft && !r.prerelease);
  const forAndroid = [...(releases || [])].filter((r) => r && !r.draft);

  for (const release of stable) {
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
    if (windows) break;
  }

  for (const release of forAndroid) {
    const assets = release.assets || [];
    const apk = assets.find(
      (a) => ANDROID_APK.test(a.name) && a.state === 'uploaded' && !/debug/i.test(a.name),
    );
    if (apk?.browser_download_url) {
      const vcMatch = apk.name.match(ANDROID_VC_IN_NAME);
      const body = release.body || '';
      const bodyVc = body.match(/"versionCode"\s*:\s*(\d+)/);
      const versionCode = vcMatch?.[1]
        ? parseInt(vcMatch[1], 10)
        : bodyVc?.[1]
          ? parseInt(bodyVc[1], 10)
          : undefined;
      android = {
        version: androidVersionFromAsset(apk.name, release.tag_name),
        versionCode,
        tag: release.tag_name,
        fileName: apk.name,
        downloadUrl: apk.browser_download_url,
        sizeBytes: apk.size,
        publishedAt: release.published_at || release.created_at,
        releasePageUrl: release.html_url,
      };
      break;
    }
  }

  return { windows, android };
}