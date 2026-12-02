import { describe, expect, it } from 'vitest';
import {
  TROY_OZ_GRAMS,
  convertFiat,
  convertGoldWeightToMoney,
  convertMoneyToGoldGrams,
  convertTroyOzToGrams,
} from './convert';

const ilsPerUnit = { USD: 3.5, EUR: 3.8, ILS: 1, JOD: 4.95 };
const gold = { usdPerGram24k: 100, ilsPerGram24k: 350 };

describe('market convert', () => {
  it('converts fiat via ILS bridge', () => {
    expect(convertFiat(10, 'USD', 'ILS', ilsPerUnit)).toBe(35);
    expect(convertFiat(35, 'ILS', 'USD', ilsPerUnit)).toBeCloseTo(10, 5);
    expect(convertFiat(1, 'EUR', 'JOD', ilsPerUnit)).toBeCloseTo(0.767676, 3);
  });

  it('applies karat and troy ounce constants', () => {
    const grams = convertTroyOzToGrams(1);
    expect(grams).toBeCloseTo(TROY_OZ_GRAMS, 6);
    expect(convertGoldWeightToMoney(1, 'USD', gold, 22, ilsPerUnit)).toBeCloseTo(100 * (22 / 24), 4);
    expect(convertMoneyToGoldGrams(50, 'USD', gold, 24, ilsPerUnit)).toBe(0.5);
  });
});