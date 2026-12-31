/**
 * @param {number} bytes
 * @param {string} [locale]
 */
export function formatFileSize(bytes, locale = 'ar') {
  const value = Number(bytes);
  if (!Number.isFinite(value) || value < 0) return '—';
  const units = locale === 'en' ? ['B', 'KB', 'MB', 'GB'] : ['ب', 'ك.ب', 'م.ب', 'ج.ب'];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  const digits = unit === 0 ? 0 : unit === 1 ? 0 : 1;
  const formatted = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ar', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(size);
  return `${formatted} ${units[unit]}`;
}

/**
 * @param {string} iso
 * @param {string} [locale]
 */
export function formatPublishedDate(iso, locale = 'ar') {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ar', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}