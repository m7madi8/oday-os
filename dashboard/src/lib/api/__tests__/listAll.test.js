import { describe, expect, it } from 'vitest';
import { collectAllPages } from '../listAll';

describe('collectAllPages', () => {
  it('loads every page instead of the first page only', async () => {
    const pages = {
      1: { data: [{ id: 1 }, { id: 2 }], meta: { pagination: { total: 3 } } },
      2: { data: [{ id: 3 }], meta: { pagination: { total: 3 } } },
    };
    const result = await collectAllPages(async ({ page }) => pages[page], { per_page: 2 });
    expect(result.data.map((row) => row.id)).toEqual([1, 2, 3]);
  });
});
