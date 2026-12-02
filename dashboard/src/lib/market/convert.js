export const TROY_OZ_GRAMS = 31.1034768;

const KARAT_OPTS = [24, 22, 21, 18];

export function convertFiat(amount, from, to, ilsPerUnit) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return null;
  if (from === to) return value;

  const ilsFrom = from === 'ILS' ? 1 : Number(ilsPerUnit?.[from]);
  const ilsTo = to === 'ILS' ? 1 : Number(ilsPerUnit?.[to]);
  if (!Number.isFinite(ilsFrom) || !Number.isFinite(ilsTo) || ilsFrom <= 0 || ilsTo <= 0) {
    return null;
  }

  return (value * ilsFrom) / ilsTo;
}

export function goldPricePerGram(gold, currency, karat = 24, ilsPerUnit = null) {
  if (!gold) return null;
  const purity = Number(karat) / 24;
  if (currency === 'USD') {
    const base = Number(gold.usdPerGram24k);
    return Number.isFinite(base) ? base * purity : null;
  }
  if (currency === 'ILS') {
    const base = Number(gold.ilsPerGram24k);
    return Number.isFinite(base) ? base * purity : null;
  }
  const usdPerGram = goldPricePerGram(gold, 'USD', karat, ilsPerUnit);
  if (!Number.isFinite(usdPerGram) || !ilsPerUnit) return null;
  return convertFiat(usdPerGram, 'USD', currency, ilsPerUnit);
}

export function convertGoldWeightToMoney(grams, currency, gold, karat = 24, ilsPerUnit = null) {
  const g = Number(grams);
  const perGram = goldPricePerGram(gold, currency, karat, ilsPerUnit);
  if (!Number.isFinite(g) || !Number.isFinite(perGram)) return null;
  return g * perGram;
}

export function convertMoneyToGoldGrams(amount, currency, gold, karat = 24, ilsPerUnit = null) {
  const perGram = goldPricePerGram(gold, currency, karat, ilsPerUnit);
  const value = Number(amount);
  if (!Number.isFinite(value) || !Number.isFinite(perGram) || perGram <= 0) return null;
  return value / perGram;
}

export function convertTroyOzToGrams(oz) {
  const value = Number(oz);
  return Number.isFinite(value) ? value * TROY_OZ_GRAMS : null;
}

export function convertGramsToTroyOz(grams) {
  const value = Number(grams);
  return Number.isFinite(value) ? value / TROY_OZ_GRAMS : null;
}

export { KARAT_OPTS };