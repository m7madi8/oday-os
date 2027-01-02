import { api } from './api/client';
import { getToken, isLocalToken } from './auth/session';
import { loadSession } from './auth/session';

const META_PREFIX = '__oday_meta:';
const memory = new Map();
const listeners = new Set();
let status = 'syncing';
let hydrating = null;
let activeCompanyId = '';

function canUseLocalStorage() {
  try {
    const key = '__oday_storage__';
    window.localStorage.setItem(key, '1');
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

const persistent = canUseLocalStorage();

function emit(next) {
  status = next;
  listeners.forEach((listener) => listener(status));
}

export function getSyncStatus() {
  return status;
}

export function onSyncStatus(listener) {
  listeners.add(listener);
  listener(status);
  return () => listeners.delete(listener);
}

async function resolveCompanyId() {
  if (activeCompanyId) return activeCompanyId;
  const session = await loadSession();
  activeCompanyId = String(session?.company?.id || '');
  return activeCompanyId;
}

function namespacedKey(key) {
  const companyId = activeCompanyId || '0';
  return `${companyId}::${key}`;
}

function metaKey(key) {
  return `${META_PREFIX}${namespacedKey(key)}`;
}

function readMeta(key) {
  if (!persistent) return { updated_at: 0, dirty: false, conflict: false };
  try {
    return JSON.parse(window.localStorage.getItem(metaKey(key)) || 'null') || { updated_at: 0, dirty: false, conflict: false };
  } catch {
    return { updated_at: 0, dirty: false, conflict: false };
  }
}

function writeLocal(key, value, updatedAt, dirty, conflict = false) {
  const storageKey = namespacedKey(key);
  if (persistent) {
    window.localStorage.setItem(storageKey, value);
    window.localStorage.setItem(metaKey(key), JSON.stringify({ updated_at: updatedAt, dirty, conflict }));
    return;
  }
  memory.set(storageKey, value);
}

function readLocal(key) {
  const storageKey = namespacedKey(key);
  if (persistent) return window.localStorage.getItem(storageKey);
  return memory.has(storageKey) ? memory.get(storageKey) : null;
}

export function clearDashboardCache() {
  activeCompanyId = '';
  if (!persistent) {
    memory.clear();
    return;
  }
  const purge = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const k = window.localStorage.key(i);
    if (!k) continue;
    if (k.startsWith(META_PREFIX) || k.includes('::')) {
      purge.push(k);
    }
  }
  purge.forEach((k) => window.localStorage.removeItem(k));
}

async function flushDirty() {
  if (!persistent) return;
  await resolveCompanyId();
  const keys = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const storageKey = window.localStorage.key(i);
    if (storageKey && storageKey.startsWith(META_PREFIX)) {
      keys.push(storageKey.slice(META_PREFIX.length));
    }
  }
  await Promise.all(keys.map(async (scoped) => {
    const sep = scoped.indexOf('::');
    if (sep < 1) return;
    const companyId = scoped.slice(0, sep);
    const key = scoped.slice(sep + 2);
    if (companyId !== activeCompanyId) return;
    if (key === 'dead-debts-v1') return;
    const meta = readMeta(key);
    const value = readLocal(key);
    if (!meta.dirty || value == null) return;
    try {
      const saved = await api(`/api/oday/mobile/items/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: { value, expected_updated_at: meta.updated_at || 0 },
      });
      writeLocal(key, value, Number(saved?.updated_at) || meta.updated_at || 0, false, false);
    } catch (err) {
      if (err?.status === 409) {
        writeLocal(key, value, meta.updated_at || 0, true, true);
      }
    }
  }));
}

async function usesLocalSession() {
  return isLocalToken(await getToken());
}

export async function syncFromServer() {
  if (await usesLocalSession()) {
    emit('offline');
    return undefined;
  }
  await resolveCompanyId();
  if (hydrating) return hydrating;
  hydrating = (async () => {
    try {
      emit('syncing');
      await flushDirty();
      const payload = await api('/api/oday/mobile/items');
      const items = payload.items || {};
      Object.entries(items).forEach(([key, row]) => {
        const meta = readMeta(key);
        const remoteUpdated = Number(row?.updated_at) || 0;
        if (meta.dirty || meta.conflict) return;
        if (typeof row?.value === 'string' && remoteUpdated >= meta.updated_at) {
          writeLocal(key, row.value, remoteUpdated, false, false);
        }
      });
      emit('synced');
    } catch {
      emit('offline');
    } finally {
      hydrating = null;
    }
  })();
  return hydrating;
}

export async function getItem(key) {
  await resolveCompanyId();
  await syncFromServer();
  return { value: readLocal(key), updated_at: readMeta(key).updated_at || 0, conflict: Boolean(readMeta(key).conflict) };
}

export async function setItem(key, value) {
  await resolveCompanyId();
  const meta = readMeta(key);
  writeLocal(key, value, meta.updated_at || 0, true, false);
  if (await usesLocalSession()) {
    emit('offline');
    return;
  }
  emit('syncing');
  try {
    const saved = await api(`/api/oday/mobile/items/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: { value, expected_updated_at: meta.updated_at || 0 },
    });
    writeLocal(key, value, Number(saved?.updated_at) || 0, false, false);
    emit('synced');
  } catch (err) {
    if (err?.status === 409) {
      writeLocal(key, value, meta.updated_at || 0, true, true);
      emit('synced');
      throw new Error('تعارض في الحفظ — توجد نسخة أحدث على الخادم. حدّث ثم أعد المحاولة.');
    }
    emit('offline');
    throw new Error('تعذر حفظ البيانات على الخادم');
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    syncFromServer();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') syncFromServer();
  });
}
