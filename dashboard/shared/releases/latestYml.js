/**
 * @param {string} yml
 * @returns {number | null}
 */
export function parseInstallerSizeFromLatestYml(yml) {
  const text = String(yml || '');
  const match =
    text.match(/^size:\s*(\d+)\s*$/m) ||
    text.match(/^\s+size:\s*(\d+)\s*$/m);
  if (!match?.[1]) return null;
  const value = Number(match[1]);
  return Number.isFinite(value) && value > 0 ? value : null;
}