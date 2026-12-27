import type { DreamSearchResponse, DreamSearchResult } from '@infinity/shared';

interface SearchState {
  results: DreamSearchResult[];
  meta: DreamSearchResponse['meta'] | null;
}

export function removeSearchResult(
  results: DreamSearchResult[],
  meta: DreamSearchResponse['meta'] | null,
  id: string,
): SearchState {
  const remainingResults = results.filter((result) => result.id !== id);

  return {
    results: remainingResults,
    meta: meta
      ? {
          ...meta,
          count: remainingResults.length,
          empty: remainingResults.length === 0,
        }
      : null,
  };
}
