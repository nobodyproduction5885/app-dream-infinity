import type { Dream } from '@infinity/shared';

import { normalizeDream } from '../entities/dream';
import type { DreamDraft } from '../models/dream-draft';
import type { TextVectorizer } from '../ports/text-vectorizer';

const WHITESPACE_SEQUENCE = /\s+/g;

/**
 * Resolves the vector for a dream payload and runs it through {@link normalizeDream} to enforce
 * domain invariants prior to persistence.
 *
 * @param draft - Dream data supplied by callers.
 * @param vectorizer - Strategy used to generate embeddings when the payload omits them.
 * @returns The fully normalised dream ready for storage.
 */
export function prepareDreamForSave(draft: DreamDraft, vectorizer: TextVectorizer): Dream {
  const vector = draft.vector ?? vectorizer.vectorize(draft.text);
  return normalizeDream({ ...draft, vector });
}

/**
 * Trims a search query and collapses repeated whitespace so that queries are normalised before
 * vectorisation. Returns `null` when the query is effectively empty.
 *
 * @param rawQuery - User-provided search string.
 * @returns A sanitised query or `null` when nothing meaningful remains.
 */
export function sanitizeSearchQuery(rawQuery: string): string | null {
  const trimmed = rawQuery.trim();
  if (trimmed.length === 0) {
    return null;
  }

  return trimmed.replace(WHITESPACE_SEQUENCE, ' ');
}
