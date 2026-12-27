import { cosine } from '@infinity/shared';
import type { ArchetypeVector, Dream, DreamSearchResult } from '@infinity/shared';

import type { DreamSearchEngine } from '../../domain/ports/dream-search-engine';

interface RankedDream {
  dream: Dream;
  score: number;
  index: number;
}

function coerceLimit(limit: number | undefined, corpusSize: number): number {
  const fallback = Math.min(10, corpusSize);
  const requested = Number.isFinite(limit) ? Math.floor(limit!) : fallback;
  if (requested <= 0) {
    return 0;
  }

  return Math.min(requested, corpusSize);
}

function compareRank(a: RankedDream, b: RankedDream): number {
  if (a.score === b.score) {
    return a.index - b.index;
  }

  return b.score - a.score;
}

/**
 * Cosine-similarity implementation of {@link DreamSearchEngine}. Keeps the defensive guards from the
 * original helper to ensure callers cannot request unbounded result sets while avoiding full
 * re-sorting of the entire corpus for small limits.
 */
export class CosineDreamSearchEngine implements DreamSearchEngine {
  search(query: ArchetypeVector, corpus: Dream[], limit = 10): DreamSearchResult[] {
    const cappedLimit = coerceLimit(limit, corpus.length);
    if (cappedLimit === 0) {
      return [];
    }

    const top: RankedDream[] = [];

    for (let index = 0; index < corpus.length; index += 1) {
      const dream = corpus[index]!;
      const score = cosine(query, dream.vector);
      const safeScore = Number.isFinite(score) ? score : Number.NEGATIVE_INFINITY;

      if (top.length < cappedLimit) {
        top.push({ dream, score: safeScore, index });
        continue;
      }

      let worstIndex = 0;
      let worst = top[0]!;

      for (let i = 1; i < top.length; i += 1) {
        const candidate = top[i]!;
        if (
          candidate.score < worst.score ||
          (candidate.score === worst.score && candidate.index > worst.index)
        ) {
          worst = candidate;
          worstIndex = i;
        }
      }

      if (safeScore > worst.score || (safeScore === worst.score && index < worst.index)) {
        top[worstIndex] = { dream, score: safeScore, index };
      }
    }

    return top.sort(compareRank).map((entry) => ({
      id: entry.dream.id,
      title: entry.dream.title,
      score: entry.score,
      t: entry.dream.t,
    }));
  }
}
