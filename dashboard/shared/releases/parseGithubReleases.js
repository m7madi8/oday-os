const WIN_EXE = /^ODAY-OS-Setup\.exe$/i;
const WIN_YML = /^latest\.yml$/i;
const ANDROID_APK = /\.apk$/i;
const ANDROID_VERSION_IN_NAME = /ODAY-OS-(\d+\.\d+\.\d+)/i;
const ANDROID_VC_IN_NAME = /-vc(\d+)(?:-|\.)/i;
const DESKTOP_TAG = /^desktop-v/i;
const ANDROID_TAG = /^android-v/i;
const LEGACY_MOBILE_TAG = /^v\d+\.\d+\.\d+-(?:mobile|android)(?:$|[-.])/i;

/**
 * @param {string} tag
 * @returns {string}
 */
export function versionFromTag(tag) {
  const raw = String(tag || '').trim();
  return raw.replace(/^(?:desktop-|android-)?v/i, '');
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

function compareSemver(left, right) {
  const a = String(left || '0').split('.').map((part) => parseInt(part, 10) || 0);
  const b = String(right || '0').split('.').map((part) => parseInt(part, 10) || 0);
  for (let i = 0; i < 3; i += 1) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0);
  }
  return 0;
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
    // Explicit platform tags are authoritative. Keep historical mixed v* releases
    // eligible so installed Windows clients are never offered a downgrade.
    if (ANDROID_TAG.test(release.tag_name) || LEGACY_MOBILE_TAG.test(release.tag_name)) continue;
    const assets = release.assets || [];
    const exe = assets.find((a) => WIN_EXE.test(a.name) && a.state === 'uploaded');
    if (!exe?.browser_download_url) continue;
    const hasUpdater = assets.some((a) => WIN_YML.test(a.name) && a.state === 'uploaded');
    const version = versionFromTag(release.tag_name);
    const candidate = {
      version,
      tag: release.tag_name,
      fileName: exe.name,
      downloadUrl: exe.browser_download_url,
      sizeBytes: exe.size,
      architecture: 'x64',
      publishedAt: release.published_at || release.created_at,
      releasePageUrl: release.html_url,
      hasUpdater,
      desktopTag: DESKTOP_TAG.test(release.tag_name),
    };
    if (!windows) {
      windows = candidate;
      continue;
    }
    const versionDelta = compareSemver(candidate.version, windows.version);
    if (versionDelta > 0) {
      windows = candidate;
      continue;
    }
    if (versionDelta === 0 && ((candidate.hasUpdater && !windows.hasUpdater)
      || (candidate.hasUpdater === windows.hasUpdater && candidate.desktopTag && !windows.desktopTag))) {
      windows = candidate;
    }
  }

  if (windows) {
    delete windows.hasUpdater;
    delete windows.desktopTag;
  }

  for (const release of forAndroid) {
    if (DESKTOP_TAG.test(release.tag_name)) continue;
    const assets = release.assets || [];
    const apk = assets.find(
      (a) => ANDROID_APK.test(a.name) && a.state === 'uploaded' && !/debug/i.test(a.name),
    );
    if (!apk?.browser_download_url) continue;
    const vcMatch = apk.name.match(ANDROID_VC_IN_NAME);
    const body = release.body || '';
    const bodyVc = body.match(/"versionCode"\s*:\s*(\d+)/);
    const versionCode = vcMatch?.[1]
      ? parseInt(vcMatch[1], 10)
      : bodyVc?.[1]
        ? parseInt(bodyVc[1], 10)
        : undefined;
    const candidate = {
      version: androidVersionFromAsset(apk.name, release.tag_name),
      versionCode,
      tag: release.tag_name,
      fileName: apk.name,
      downloadUrl: apk.browser_download_url,
      sizeBytes: apk.size,
      publishedAt: release.published_at || release.created_at,
      releasePageUrl: release.html_url,
    };
    if (!android) {
      android = candidate;
      continue;
    }
    const currentCode = Number(android.versionCode) || 0;
    const nextCode = Number(candidate.versionCode) || 0;
    if (nextCode > currentCode) {
      android = candidate;
      continue;
    }
    if (nextCode === currentCode && compareSemver(candidate.version, android.version) > 0) {
      android = candidate;
    }
  }

  return { windows, android };
}
