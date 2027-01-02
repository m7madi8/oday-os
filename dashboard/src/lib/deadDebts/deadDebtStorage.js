import { api } from '../api/client';

export const DEAD_DEBTS_STORAGE_KEY = 'dead-debts-v1';

export async function loadDeadDebts() {
  const res = await api('/api/oday/mobile/dead-debts');
  return Array.isArray(res?.data) ? res.data : [];
}

export async function createDeadDebt(row) {
  const res = await api('/api/oday/mobile/dead-debts', {
    method: 'POST',
    headers: { 'Idempotency-Key': `dead-debt-create-${row.id}` },
    body: row,
  });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function updateDeadDebt(row) {
  const res = await api(`/api/oday/mobile/dead-debts/${encodeURIComponent(row.id)}`, {
    method: 'PUT',
    body: {
      client_name: row.client_name,
      amount: row.amount,
      debt_year: row.debt_year,
      notes: row.notes,
      expected_revision: Number(row.revision) || 1,
    },
  });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function deleteDeadDebt(row) {
  const res = await api(`/api/oday/mobile/dead-debts/${encodeURIComponent(row.id)}`, {
    method: 'DELETE',
    body: { expected_revision: Number(row.revision) || 1 },
  });
  return Array.isArray(res?.data) ? res.data : [];
}

export async function importMissingDeadDebts(rows) {
  const res = await api('/api/oday/mobile/dead-debts/import-missing', {
    method: 'POST',
    headers: { 'Idempotency-Key': `dead-debt-import-${rows.map((row) => row.id).join('-').slice(0, 60)}` },
    body: { records: rows },
  });
  return Array.isArray(res?.data) ? res.data : [];
}

export function createDeadDebtId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `dd-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizeDeadDebt(row) {
  return {
    id: row.id || createDeadDebtId(),
    client_name: String(row.client_name || '').trim(),
    amount: Number(row.amount) || 0,
    debt_year: row.debt_year ? String(row.debt_year) : '',
    notes: String(row.notes || '').trim(),
    created_at: Number(row.created_at) || Date.now(),
    updated_at: Number(row.updated_at) || Date.now(),
    revision: Number(row.revision) || 1,
  };
}
