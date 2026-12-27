import type { ArchetypeVector, Dream, DreamSearchResult } from '@infinity/shared';

/**
 * Search abstraction that ranks stored dreams for a given query vector. Keeping the interface small
 * makes it easy to swap the similarity algorithm or offload to dedicated infrastructure without
 * touching higher layers.
 */
export interface DreamSearchEngine {
  search(query: ArchetypeVector, corpus: Dream[], limit?: number): DreamSearchResult[];
}
