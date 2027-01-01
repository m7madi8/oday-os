import { createExpenseCategory, listExpenseCategories } from '../api/expenseCategories';

let cache = null;
let cacheAt = 0;
const TTL_MS = 60_000;

async function loadCategories() {
  if (cache && Date.now() - cacheAt < TTL_MS) return cache;
  const res = await listExpenseCategories({ per_page: 200 });
  cache = res?.data || [];
  cacheAt = Date.now();
  return cache;
}

/**
 * Map office settings category name to Invoice Ninja expense_category_id (create if missing).
 * @param {string} name
 * @returns {Promise<string|undefined>}
 */
export async function resolveExpenseCategoryId(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return undefined;
  const rows = await loadCategories();
  const exact = rows.find((row) => String(row.name || '').trim() === trimmed);
  if (exact?.id) return exact.id;
  const created = await createExpenseCategory({ name: trimmed });
  cache = null;
  return created?.data?.id;
}

export function clearExpenseCategoryCache() {
  cache = null;
  cacheAt = 0;
}