import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseInstallerSizeFromLatestYml } from '../shared/releases/latestYml.js';
import { parseGithubReleases } from '../shared/releases/parseGithubReleases.js';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const GITHUB_RELEASES_URL =
  'https://api.github.com/repos/m7madi8/oday-os/releases?per_page=30';
const WEB_APP_URL = 'https://oday-os-two.vercel.app/';

function loadFallback() {
  const file = path.join(dirname, '..', 'public', 'releases-fallback.json');
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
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

export function releasesDevApiPlugin() {
  return {
    name: 'oday-releases-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/releases', async (req, res) => {
        if (req.method !== 'GET') {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'method_not_allowed' }));
          return;
        }
        res.setHeader('Content-Type', 'application/json');
        try {
          const response = await fetch(GITHUB_RELEASES_URL, {
            headers: {
              Accept: 'application/vnd.github+json',
              'User-Agent': 'oday-os-download-center-dev',
            },
          });
          if (!response.ok) throw new Error(String(response.status));
          const releases = await response.json();
          const platforms = parseGithubReleases(releases);
          if (platforms.windows?.tag) {
            const release = releases.find((r) => r.tag_name === platforms.windows.tag);
            const ymlAsset = release?.assets?.find((a) => a.name === 'latest.yml');
            if (ymlAsset?.browser_download_url) {
              try {
                const yml = await fetch(ymlAsset.browser_download_url).then((r) => r.text());
                const size = parseInstallerSizeFromLatestYml(yml);
                if (size) platforms.windows.sizeBytes = size;
              } catch {
                /* ignore */
              }
            }
          }
          res.end(
            JSON.stringify({
              fetchedAt: new Date().toISOString(),
              source: 'github',
              platforms: { ...platforms, web: { url: WEB_APP_URL } },
            }),
          );
        } catch {
          res.end(JSON.stringify(loadFallback()));
        }
      });
    },
  };
}