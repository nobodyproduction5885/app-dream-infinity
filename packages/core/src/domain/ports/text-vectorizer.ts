import type { ArchetypeVector } from '@infinity/shared';

/**
 * Transforms free-form text into an archetype vector suitable for similarity comparisons. The
 * implementation is provided by the embedding package today but can later be replaced with learned
 * models or remote services without affecting callers.
 */
export interface TextVectorizer {
  vectorize(text: string): ArchetypeVector;
}
