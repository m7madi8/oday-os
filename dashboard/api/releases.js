import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseInstallerSizeFromLatestYml } from '../shared/releases/latestYml.js';
import { parseGithubReleases } from '../shared/releases/parseGithubReleases.js';

const dirname = path.dirname(fileURLToPath(import.meta.url));

const GITHUB_RELEASES_URL =
  'https://api.github.com/repos/m7madi8/oday-os/releases?per_page=30';
const WEB_APP_URL = 'https://oday-os-two.vercel.app/';

/** @type {import('../shared/releases/types.js').ReleaseManifest | null} */
let memoryCache = null;
let memoryCacheAt = 0;
const MEMORY_TTL_MS = 5 * 60 * 1000;

/**
 * @returns {Promise<import('../shared/releases/types.js').ReleaseManifest>}
 */
async function loadFallbackManifest() {
  const file = path.join(dirname, '..', 'public', 'releases-fallback.json');
  const raw = fs.readFileSync(file, 'utf8');
  const json = JSON.parse(raw);
  return {
    fetchedAt: json.generatedAt || new Date().toISOString(),
    source: 'fallback',
    platforms: {
      windows: json.platforms?.windows ?? null,
      android: json.platforms?.android ?? null,
      web: { url: json.platforms?.web?.url || WEB_APP_URL },
    },
  };
}

/**
 * @returns {Promise<import('../shared/releases/types.js').ReleaseManifest>}
 */
async function fetchFromGithub() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'oday-os-download-center',
  };
  const token = process.env.GITHUB_TOKEN || process.env.GITHUB_RELEASES_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(GITHUB_RELEASES_URL, { headers });
  if (response.status === 403 || response.status === 429) {
    const err = new Error('github_rate_limited');
    err.status = response.status;
    throw err;
  }
  if (!response.ok) {
    const err = new Error('github_fetch_failed');
    err.status = response.status;
    throw err;
  }

  const releases = await response.json();
  const platforms = parseGithubReleases(releases);
  await enrichWindowsInstallerSize(platforms, releases);
  return {
    fetchedAt: new Date().toISOString(),
    source: 'github',
    platforms: {
      ...platforms,
      web: { url: WEB_APP_URL },
    },
  };
}

/**
 * GitHub asset metadata size can diverge from updater metadata; prefer latest.yml.
 * @param {import('../shared/releases/types.js').ReleaseManifest['platforms']} platforms
 * @param {import('../shared/releases/types.js').GithubRelease[]} releases
 */
async function enrichWindowsInstallerSize(platforms, releases) {
  if (!platforms?.windows?.tag) return;
  const release = releases.find((r) => r.tag_name === platforms.windows.tag);
  const ymlAsset = release?.assets?.find((a) => a.name === 'latest.yml');
  if (!ymlAsset?.browser_download_url) return;
  try {
    const yml = await fetch(ymlAsset.browser_download_url).then((r) => r.text());
    const size = parseInstallerSizeFromLatestYml(yml);
    if (size) platforms.windows.sizeBytes = size;
  } catch {
    /* keep GitHub asset size */
  }
}

/**
 * @returns {Promise<import('../shared/releases/types.js').ReleaseManifest>}
 */
async function resolveManifest() {
  const now = Date.now();
  if (memoryCache && now - memoryCacheAt < MEMORY_TTL_MS) {
    return memoryCache;
  }

  try {
    const manifest = await fetchFromGithub();
    memoryCache = manifest;
    memoryCacheAt = now;
    return manifest;
  } catch {
    try {
      const manifest = await loadFallbackManifest();
      memoryCache = manifest;
      memoryCacheAt = now;
      return manifest;
    } catch {
      if (memoryCache) return memoryCache;
      throw new Error('releases_unavailable');
    }
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method_not_allowed' });
  }

  try {
    const manifest = await resolveManifest();
    res.setHeader(
      'Cache-Control',
      'public, s-maxage=300, stale-while-revalidate=3600',
    );
    return res.status(200).json(manifest);
  } catch {
    return res.status(503).json({
      error: 'releases_unavailable',
      message: 'تعذّر تحميل بيانات الإصدارات حاليًا.',
    });
  }
}