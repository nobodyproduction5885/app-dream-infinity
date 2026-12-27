import type {
  ArchetypeVector,
  Dream,
  DreamSearchResult,
  DreamUpdateInput,
  UUID,
} from '@infinity/shared';

import type { DreamRepository } from '../domain/ports/dream-repository';
import type { DreamSearchEngine } from '../domain/ports/dream-search-engine';
import type { TextVectorizer } from '../domain/ports/text-vectorizer';
import type { DreamDraft } from '../domain/models/dream-draft';
import { prepareDreamForSave, sanitizeSearchQuery } from '../domain/services/dream-preparation';
import { applyDreamUpdate } from '../domain/services/dream-update';
import {
  type SearchVectorCache,
  createSearchVectorCache,
} from '../domain/services/search-vector-cache';

export type CreateDreamParams = DreamDraft;

export interface DreamApplication {
  saveDream(dream: CreateDreamParams): Dream;
  listDreams(): Dream[];
  findDream(id: UUID): Dream | null;
  clearDreams(): void;
  countDreams(): number;
  searchDreams(query: string, limit?: number): DreamSearchResult[];
  vectorize(text: string): ArchetypeVector;
  getLastSearchMeta(): DreamSearchMeta | null;
  updateDream(id: UUID, update: DreamUpdateInput): Dream | null;
  removeDream(id: UUID): boolean;
}

export interface DreamApplicationDependencies {
  repository: DreamRepository;
  searchEngine: DreamSearchEngine;
  vectorizer: TextVectorizer;
  searchCache?: SearchVectorCache;
}

export interface DreamSearchMeta {
  query: string;
  limit?: number;
  resultCount: number;
  cachedVector: boolean;
  empty: boolean;
  timestamp: string;
  reason?: 'empty-query';
}

/**
 * Coordinates domain use-cases while keeping storage, search, and vectorization behind injected
 * interfaces. Operational telemetry is intentionally excluded from this contract.
 */
export class DreamApplicationImpl implements DreamApplication {
  #repository: DreamRepository;
  #searchEngine: DreamSearchEngine;
  #vectorizer: TextVectorizer;
  #searchCache: SearchVectorCache;
  #lastSearchMeta: DreamSearchMeta | null = null;

  constructor(dependencies: DreamApplicationDependencies) {
    this.#repository = dependencies.repository;
    this.#searchEngine = dependencies.searchEngine;
    this.#vectorizer = dependencies.vectorizer;
    this.#searchCache = dependencies.searchCache ?? createSearchVectorCache();
  }

  saveDream(dream: CreateDreamParams): Dream {
    const normalized = prepareDreamForSave(dream, this.#vectorizer);
    return this.#repository.save(normalized);
  }

  listDreams(): Dream[] {
    return this.#repository.list();
  }

  findDream(id: UUID): Dream | null {
    return this.#repository.findById(id);
  }

  clearDreams(): void {
    this.#repository.clear();
  }

  countDreams(): number {
    return this.#repository.count();
  }

  searchDreams(rawQuery: string, limit?: number): DreamSearchResult[] {
    const normalizedLimit =
      typeof limit === 'number' && Number.isFinite(limit) && limit > 0 ? limit : undefined;
    const query = sanitizeSearchQuery(rawQuery);
    const timestamp = new Date().toISOString();

    if (!query) {
      this.#lastSearchMeta = {
        cachedVector: false,
        query: '',
        limit: normalizedLimit,
        resultCount: 0,
        empty: true,
        timestamp,
        reason: 'empty-query',
      };
      return [];
    }

    const cached = this.#searchCache.get(query);
    const vector = cached?.vector ?? this.#vectorizer.vectorize(query);
    if (!cached) {
      this.#searchCache.set(query, vector);
    }

    const results = this.#searchEngine.search(vector, this.#repository.list(), normalizedLimit);
    this.#lastSearchMeta = {
      cachedVector: Boolean(cached),
      query,
      limit: normalizedLimit,
      resultCount: results.length,
      empty: results.length === 0,
      timestamp,
    };

    return results;
  }

  vectorize(text: string): ArchetypeVector {
    return this.#vectorizer.vectorize(text);
  }

  getLastSearchMeta(): DreamSearchMeta | null {
    return this.#lastSearchMeta;
  }

  updateDream(id: UUID, update: DreamUpdateInput): Dream | null {
    const current = this.#repository.findById(id);
    if (!current) {
      return null;
    }

    const next = applyDreamUpdate(current, update, this.#vectorizer);
    return this.#repository.save(next);
  }

  removeDream(id: UUID): boolean {
    return this.#repository.delete(id);
  }
}
