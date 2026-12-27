import type { Dream, DreamUpdateInput } from '@infinity/shared';

import { normalizeDream } from '../entities/dream';
import type { TextVectorizer } from '../ports/text-vectorizer';

/**
 * Applies caller-controlled content updates. Identity, privacy, timestamps, and vectors remain
 * application-owned. Text edits regenerate the deterministic local vector.
 */
export function applyDreamUpdate(
  current: Dream,
  update: DreamUpdateInput,
  vectorizer: TextVectorizer,
): Dream {
  const nextText = update.text ?? current.text;
  const nextVector = update.text !== undefined ? vectorizer.vectorize(nextText) : current.vector;

  return normalizeDream({
    ...current,
    ...update,
    text: nextText,
    vector: nextVector,
    tags: update.tags ?? current.tags,
    privacy: 'private',
  });
}
