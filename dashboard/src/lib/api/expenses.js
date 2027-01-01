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

export function createExpense(body) {
  return api('/api/v1/expenses', { method: 'POST', body });
}

export function updateExpense(id, body) {
  return api(`/api/v1/expenses/${id}`, { method: 'PUT', body });
}
