import { describe, expect, it } from 'vitest';

import { removeSearchResult } from '../packages/ui/lib/search-state';

describe('UI search state', () => {
  it('updates the result count and empty flag when a deleted dream was the last match', () => {
    const result = removeSearchResult(
      [
        {
          id: 'dream-1',
          title: 'Fictional observatory',
          t: '2026-01-01T00:00:00.000Z',
          score: 1,
        },
      ],
      { count: 1, limit: 10, cacheHit: false, empty: false },
      'dream-1',
    );

    expect(result).toEqual({
      results: [],
      meta: { count: 0, limit: 10, cacheHit: false, empty: true },
    });
  });
});
