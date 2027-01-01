import { describe, expect, it } from 'vitest';
import { summarizeProjectProfit } from '../projectProfit';

describe('summarizeProjectProfit', () => {
  it('sums income and expenses for project and year', () => {
    const result = summarizeProjectProfit(
      [
        { project_id: 'p1', date: '2026-03-01', amount: 1000, refunded: 0 },
        { project_id: 'p2', date: '2026-03-01', amount: 500, refunded: 0 },
      ],
      [
        { project_id: 'p1', date: '2026-04-10', amount: 200 },
      ],
      'p1',
      2026,
    );
    expect(result).toEqual({ income: 1000, expenses: 200, profit: 800 });
  });
});