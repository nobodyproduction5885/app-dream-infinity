import { embedTextDream } from '@infinity/embedding';
import type { ArchetypeVector } from '@infinity/shared';

import type { TextVectorizer } from '../../domain/ports/text-vectorizer';

/**
 * Adapter around the lexical embedding heuristics. Keeps the dependency on the embedding package at
 * the infrastructure layer so application services rely solely on the {@link TextVectorizer}
 * interface.
 */
export class EmbeddingTextVectorizer implements TextVectorizer {
  vectorize(text: string): ArchetypeVector {
    return embedTextDream(text);
  }
}
