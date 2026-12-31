import { getToken, isLocalToken } from '../auth/session';

let timer;
let pending = false;

export function scheduleBackupChangeNotify() {
  pending = true;
  if (timer) return;
  timer = setTimeout(flushBackupChangeNotify, 1500);
}

async function flushBackupChangeNotify() {
  timer = null;
  if (!pending) return;
  pending = false;
  const token = await getToken();
  if (!token || isLocalToken(token)) return;
  try {
    const { notifyBackupChange } = await import('../api/backup');
    await notifyBackupChange();
  } catch {
    /* non-blocking */
  }
}

export function attachBackupChangeNotify(apiFn) {
  return async function wrapped(path, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const result = await apiFn(path, options);
    if (method !== 'GET' && method !== 'HEAD' && !String(path).includes('/api/backup/')) {
      scheduleBackupChangeNotify();
    }
    return result;
  };
}