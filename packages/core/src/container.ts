import {
  DreamApplicationImpl,
  type DreamApplicationDependencies,
  DreamApplication,
} from './application/dream-application';
import type { DreamRepository } from './domain/ports/dream-repository';
import type { DreamSearchEngine } from './domain/ports/dream-search-engine';
import type { TextVectorizer } from './domain/ports/text-vectorizer';
import { InMemoryDreamRepository } from './infrastructure/memory/in-memory-dream-repository';
import { CosineDreamSearchEngine } from './infrastructure/search/cosine-dream-search-engine';
import { EmbeddingTextVectorizer } from './infrastructure/vectorizer/embedding-text-vectorizer';
import {
  createSearchVectorCache,
  type SearchVectorCache,
} from './domain/services/search-vector-cache';

export interface DreamModuleOptions {
  repository?: DreamRepository;
  searchEngine?: DreamSearchEngine;
  vectorizer?: TextVectorizer;
  searchCache?: SearchVectorCache;
  searchCacheTtlMs?: number;
  searchCacheMaxEntries?: number;
}

export interface DreamModule {
  application: DreamApplication;
  repository: DreamRepository;
  searchEngine: DreamSearchEngine;
  vectorizer: TextVectorizer;
}

function resolveDependencies(options: DreamModuleOptions = {}): DreamApplicationDependencies {
  return {
    repository: options.repository ?? new InMemoryDreamRepository(),
    searchEngine: options.searchEngine ?? new CosineDreamSearchEngine(),
    vectorizer: options.vectorizer ?? new EmbeddingTextVectorizer(),
    searchCache:
      options.searchCache ??
      createSearchVectorCache({
        ttlMs: options.searchCacheTtlMs,
        maxEntries: options.searchCacheMaxEntries,
      }),
  } satisfies DreamApplicationDependencies;
}

/**
 * Wires the default infrastructure adapters together and exposes the assembled application service.
 * Callers can override individual dependencies for testing or when integrating external systems.
 */
export function createDreamModule(options: DreamModuleOptions = {}): DreamModule {
  const dependencies = resolveDependencies(options);
  const application = new DreamApplicationImpl(dependencies);

  return {
    application,
    repository: dependencies.repository,
    searchEngine: dependencies.searchEngine,
    vectorizer: dependencies.vectorizer,
  };
}
