/** @param {string} path */
export function parseProjectDetailId(path) {
  const normalized = (path || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const match = normalized.match(/^\/projects\/([^/]+)$/);
  if (!match || match[1] === 'new') return null;
  return decodeURIComponent(match[1]);
}

/** @param {string} path */
export function parseClientDetailId(path) {
  const normalized = (path || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const match = normalized.match(/^\/clients\/([^/]+)$/);
  if (!match) return null;
  return decodeURIComponent(match[1]);
}

/** @param {string} projectId */
export function pathForProject(projectId) {
  return `/projects/${encodeURIComponent(projectId)}`;
}

/** @param {string} clientId */
export function pathForClient(clientId) {
  return `/clients/${encodeURIComponent(clientId)}`;
}