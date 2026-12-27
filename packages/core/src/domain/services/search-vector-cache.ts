import type { ArchetypeVector } from '@infinity/shared';

export interface SearchVectorCacheOptions {
  /** Milliseconds before a cached vector expires. Defaults to five minutes. */
  ttlMs?: number;
  /** Maximum amount of cached entries to retain before evicting the oldest. */
  maxEntries?: number;
  /** Clock provider mainly used by tests. */
  now?: () => number;
}

export interface SearchVectorCacheHit {
  vector: ArchetypeVector;
  expiresAt: number;
}

export interface SearchVectorCache {
  get(query: string): SearchVectorCacheHit | null;
  set(query: string, vector: ArchetypeVector): void;
  size(): number;
  clear(): void;
}

const DEFAULT_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_ENTRIES = 128;

function cloneVector(vector: ArchetypeVector): ArchetypeVector {
  return { ...vector } satisfies ArchetypeVector;
}

export function createSearchVectorCache(options: SearchVectorCacheOptions = {}): SearchVectorCache {
  const ttl = options.ttlMs ?? DEFAULT_TTL_MS;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const now = options.now ?? Date.now;

  const entries = new Map<string, { value: ArchetypeVector; expiresAt: number }>();

  function evictExpired(current = now()): void {
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= current) {
        entries.delete(key);
      }
    }
  }

  function evictOverflow(): void {
    while (entries.size > maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) {
        break;
      }
      entries.delete(oldestKey);
    }
  }

  return {
    get(query: string): SearchVectorCacheHit | null {
      evictExpired();
      const entry = entries.get(query);
      if (!entry) {
        return null;
      }

      return { vector: cloneVector(entry.value), expiresAt: entry.expiresAt };
    },
    set(query: string, vector: ArchetypeVector): void {
      const expiresAt = now() + ttl;
      entries.set(query, { value: cloneVector(vector), expiresAt });
      evictExpired(expiresAt - ttl);
      evictOverflow();
    },
    size(): number {
      evictExpired();
      return entries.size;
    },
    clear(): void {
      entries.clear();
    },
  } satisfies SearchVectorCache;
}

export const SEARCH_VECTOR_CACHE_DEFAULTS = {
  ttlMs: DEFAULT_TTL_MS,
  maxEntries: DEFAULT_MAX_ENTRIES,
} as const;
