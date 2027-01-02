import { api } from './client';

export function listPayments(params = {}) {
  return api('/api/v1/payments', {
    query: {
      page: params.page ?? 1,
      per_page: params.per_page ?? 50,
      filter: params.filter,
      client_id: params.client_id,
      status: params.status,
      include: 'client',
    },
  });
}

export function createPayment(body, idempotencyKey) {
  const key = idempotencyKey || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pay-${Date.now()}`);
  return api('/api/v1/payments', {
    method: 'POST',
    headers: { 'Idempotency-Key': key },
    body: { ...body, idempotency_key: String(key).slice(0, 64) },
  });
}
