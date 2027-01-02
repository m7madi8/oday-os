/**
 * Client-side helper kept for tests and fallbacks.
 * Authoritative project profit is loaded from the backend and never mixes currencies.
 *
 * @param {Array<object>} payments
 * @param {Array<object>} expenses
 * @param {string} projectId
 * @param {number} year
 */
export function summarizeProjectProfit(payments, expenses, projectId, year) {
  const pid = String(projectId);
  const buckets = new Map();

  const bucketFor = (row) => {
    const code = String(row.currency_code || row.currency_id || 'ILS');
    if (!buckets.has(code)) {
      buckets.set(code, { currency_code: code, income: 0, expenses: 0, profit: 0 });
    }
    return buckets.get(code);
  };

  (payments || []).forEach((row) => {
    if (String(row.project_id) !== pid) return;
    const d = parseRowYear(row.date);
    if (d !== year) return;
    const bucket = bucketFor(row);
    bucket.income += Number(row.amount) - Number(row.refunded || 0);
  });

  (expenses || []).forEach((row) => {
    if (String(row.project_id) !== pid) return;
    const d = parseRowYear(row.date || row.expense_date);
    if (d !== year) return;
    const bucket = bucketFor(row);
    bucket.expenses += Number(row.amount) || 0;
  });

  if (buckets.size === 0) return null;

  const currencies = [...buckets.values()].map((row) => ({
    ...row,
    profit: row.income - row.expenses,
  }));

  if (currencies.length === 1) {
    return {
      income: currencies[0].income,
      expenses: currencies[0].expenses,
      profit: currencies[0].profit,
    };
  }

  return { currencies, mixed: true };
}

function parseRowYear(value) {
  if (!value) return null;
  const text = String(value).slice(0, 4);
  const year = Number(text);
  return Number.isFinite(year) ? year : null;
}
