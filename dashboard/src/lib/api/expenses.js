import { withRecordVersion } from './recordVersion';
import { api } from './client';

export function listExpenses(params = {}) {
  return api('/api/v1/expenses', {
    query: {
      page: params.page ?? 1,
      per_page: params.per_page ?? 50,
      filter: params.filter,
      include: params.include,
      status: params.status,
    },
  });
}

export function createExpense(body, idempotencyKey) {
  const key = idempotencyKey || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `exp-${Date.now()}`);
  return api('/api/v1/expenses', {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body,
  });
}

export function updateExpense(id, body, version) {
  return api(`/api/v1/expenses/${id}`, { method: 'PUT', body: withRecordVersion(body, version) });
}
