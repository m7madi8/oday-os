import { writeFileSync } from 'node:fs';
import path from 'node:path';

export function uiDeployPlugin() {
  let buildId = 'dev';
  let outDir = 'dist';

  return {
    name: 'oday-ui-deploy-json',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
      buildId =
        process.env.VERCEL_GIT_COMMIT_SHA ||
        process.env.GITHUB_SHA ||
        process.env.ODAY_UI_BUILD_ID ||
        `local-${Date.now()}`;
    },
    transformIndexHtml(html) {
      return html.replace(
        '</head>',
        `<meta name="oday-ui-build-id" content="${buildId}">\n</head>`,
      );
    },
    closeBundle() {
      const payload = {
        buildId,
        builtAt: new Date().toISOString(),
      };
      writeFileSync(path.join(outDir, 'ui-deploy.json'), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    },
  };
}