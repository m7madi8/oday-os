import { describe, expect, it } from 'vitest';
import { formatProjectMoney } from '../formatProjectMoney';

describe('project ledger display', () => {
  it('does not use the office currency for foreign funds', () => {
    expect(formatProjectMoney('1.234', 'JOD')).toBe('1.234 JOD');
    expect(formatProjectMoney('100.00', 'USD')).toBe('100.00 USD');
  });
  it('preserves large exact values, signs, and subcent digits', () => {
    expect(formatProjectMoney('-99999999999999.123456', 'ILS')).toBe('-99,999,999,999,999.123456 ILS');
  });
  it('hides values and rejects missing amounts rather than inventing zero', () => {
    expect(formatProjectMoney('123', 'USD', true)).toBe('•••• USD');
    expect(formatProjectMoney(null, 'USD')).toBe('—');
  });
});
