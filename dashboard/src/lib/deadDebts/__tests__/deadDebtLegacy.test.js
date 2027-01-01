import { describe, expect, it } from 'vitest';
import { normalizeDeadDebt } from '../deadDebtStorage';
import { mergeDeadDebtLists as merge } from '../deadDebtLegacy';

describe('deadDebtLegacy', () => {
  it('merges without duplicating fingerprint', () => {
    const server = [
      normalizeDeadDebt({ id: '1', client_name: 'أ', amount: 100, debt_year: '2020' }),
    ];
    const legacy = [
      normalizeDeadDebt({ id: '2', client_name: 'أ', amount: 100, debt_year: '2020' }),
      normalizeDeadDebt({ id: '3', client_name: 'ب', amount: 50, debt_year: '2019' }),
    ];
    const merged = merge(server, legacy);
    expect(merged).toHaveLength(2);
    expect(merged.some((r) => r.client_name === 'ب')).toBe(true);
  });
});