const CURRENCY_LABEL = {
  USD: 'دولار',
  ILS: 'شيكل',
  EUR: 'يورو',
  JOD: 'دينار',
};

const DISPLAY_TZ = 'Asia/Hebron';

export function currencyLabel(code) {
  return CURRENCY_LABEL[code] || code;
}

export function formatRate(value, decimals = 4) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 'السعر غير متاح حاليا';
  return n.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export function formatMoney(value, currency, hidden) {
  if (hidden) return '••••';
  const n = Number(value);
  if (!Number.isFinite(n)) return 'السعر غير متاح حاليا';
  const digits = 2;
  return `${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${currencyLabel(currency)}`;
}

export function formatTimestamp(iso, timeZone = DISPLAY_TZ) {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('ar', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone,
    });
  } catch {
    return iso;
  }
}
