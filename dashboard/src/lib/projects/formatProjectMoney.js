/** Format server DECIMAL strings without converting to a binary float. */
export function formatProjectMoney(amount, currencyCode, hidden = false) {
  const code = String(currencyCode || 'UNKNOWN');
  if (hidden) return `•••• ${code}`;
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(amount ?? ''));
  if (!match) return '—';
  const [, sign, whole, fraction = ''] = match;
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${grouped}.${fraction.padEnd(2, '0')} ${code}`;
}
