import { api } from './client';

export function listExpenseCategories(params = {}) {
  return api('/api/v1/expense_categories', {
    query: {
      page: params.page ?? 1,
      per_page: params.per_page ?? 100,
    },
  });
}

export function createExpenseCategory(body) {
  return api('/api/v1/expense_categories', { method: 'POST', body });
}