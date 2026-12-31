import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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