/**
 * @param {Array<object>} payments
 * @param {Array<object>} expenses
 * @param {string} projectId
 * @param {number} year
 */
export function summarizeProjectProfit(payments, expenses, projectId, year) {
  const pid = String(projectId);
  let income = 0;
  let expenseTotal = 0;

  (payments || []).forEach((row) => {
    if (String(row.project_id) !== pid) return;
    const d = parseRowYear(row.date);
    if (d !== year) return;
    income += Number(row.amount) - Number(row.refunded || 0);
  });

  (expenses || []).forEach((row) => {
    if (String(row.project_id) !== pid) return;
    const d = parseRowYear(row.date || row.expense_date);
    if (d !== year) return;
    expenseTotal += Number(row.amount) || 0;
  });

  if (income === 0 && expenseTotal === 0) return null;

  return {
    income,
    expenses: expenseTotal,
    profit: income - expenseTotal,
  };
}

function parseRowYear(value) {
  if (!value) return null;
  const text = String(value).slice(0, 4);
  const year = Number(text);
  return Number.isFinite(year) ? year : null;
}