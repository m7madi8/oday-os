import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export function pwaSwPlugin() {
  let buildId = 'dev';
  let outDir = 'dist';

  return {
    name: 'oday-pwa-sw',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
      buildId =
        process.env.VERCEL_GIT_COMMIT_SHA ||
        process.env.GITHUB_SHA ||
        process.env.ODAY_UI_BUILD_ID ||
        `local-${Date.now()}`;
    },
    closeBundle() {
      const swPath = path.join(outDir, 'sw.js');
      if (!existsSync(swPath)) return;
      const source = readFileSync(swPath, 'utf8').split('__ODAY_SW_CACHE__').join(buildId);
      writeFileSync(swPath, source, 'utf8');
    },
  };
}
