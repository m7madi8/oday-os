import { DEAD_DEBTS_STORAGE_KEY, normalizeDeadDebt } from './deadDebtStorage';

const LEGACY_PLAIN_KEY = DEAD_DEBTS_STORAGE_KEY;
const LEGACY_BACKUP_SUFFIX = '-legacy-backup-local';

function parseList(raw) {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/**
 * Reads dead-debt rows stored before company namespacing (device-only legacy).
 * @returns {Array<import('./deadDebtStorage').normalizeDeadDebt extends (x: infer T) => unknown ? ReturnType<typeof normalizeDeadDebt> : never>}
 */
export function readLegacyLocalDeadDebts() {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  const plain = window.localStorage.getItem(LEGACY_PLAIN_KEY);
  const rows = parseList(plain).map((row) => normalizeDeadDebt(row));
  const seen = new Set();
  return rows.filter((row) => {
    const key = row.id || `${row.client_name}:${row.amount}:${row.debt_year}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * @param {Array} serverRows
 * @param {Array} legacyRows
 */
export function mergeDeadDebtLists(serverRows, legacyRows) {
  const byId = new Map();
  (serverRows || []).forEach((row) => {
    byId.set(row.id, normalizeDeadDebt(row));
  });
  (legacyRows || []).forEach((row) => {
    const normalized = normalizeDeadDebt(row);
    if (byId.has(normalized.id)) return;
    const fingerprint = `${normalized.client_name}::${normalized.amount}::${normalized.debt_year}`;
    const duplicate = [...byId.values()].some(
      (existing) => `${existing.client_name}::${existing.amount}::${existing.debt_year}` === fingerprint,
    );
    if (!duplicate) byId.set(normalized.id, normalized);
  });
  return [...byId.values()].sort((a, b) => (b.updated_at || 0) - (a.updated_at || 0));
}

export function archiveLegacyLocalDeadDebts(legacyRows) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const stamp = Date.now();
  window.localStorage.setItem(
    `${LEGACY_PLAIN_KEY}${LEGACY_BACKUP_SUFFIX}`,
    JSON.stringify({ archived_at: stamp, rows: legacyRows }),
  );
  window.localStorage.removeItem(LEGACY_PLAIN_KEY);
}

export function clearLegacyLocalDeadDebtsOnly() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  window.localStorage.removeItem(LEGACY_PLAIN_KEY);
}