import type { Dream, UUID } from '@infinity/shared';

import { normalizeDream } from '../../domain/entities/dream';
import type { DreamRepository } from '../../domain/ports/dream-repository';

/**
 * Internal representation of a dream that enforces immutability for stored vectors and tag lists to
 * prevent accidental mutations from leaking across requests.
 */
type StoredDream = Readonly<Omit<Dream, 'tags'>> & {
  readonly tags?: readonly string[];
  readonly vector: Readonly<Dream['vector']>;
};

/**
 * Produces a mutable clone of the stored dream that callers can safely mutate without affecting the
 * underlying store.
 *
 * @param dream - Stored dream to clone.
 * @returns A deep copy of the stored dream.
 */
function cloneDream(dream: StoredDream): Dream {
  return {
    ...dream,
    tags: dream.tags ? [...dream.tags] : undefined,
    vector: { ...dream.vector },
  };
}

/**
 * Freezes dream fields to enforce immutability once persisted in the in-memory store.
 *
 * @param dream - Normalised dream to protect.
 * @returns An immutable view used internally by the store.
 */
function toStoredDream(dream: Dream): StoredDream {
  return Object.freeze({
    ...dream,
    tags: dream.tags ? Object.freeze([...dream.tags]) : undefined,
    vector: Object.freeze({ ...dream.vector }),
  }) as StoredDream;
}

/**
 * Minimal in-memory persistence layer used by the demo server. The store maintains insertion order
 * for deterministic listing and keeps index maps for quick lookups and updates.
 */
class InMemoryDreamStore {
  #order: UUID[] = [];
  #byId = new Map<UUID, StoredDream>();
  #positions = new Map<UUID, number>();

  /**
   * Inserts or replaces a dream while preserving the original insertion order so list operations
   * remain stable across updates.
   */
  add(dream: Dream): Dream {
    const normalizedDream = normalizeDream(dream);
    const stored = toStoredDream(normalizedDream);
    const existingIndex = this.#positions.get(stored.id);

    if (existingIndex === undefined) {
      this.#order.push(stored.id);
      this.#positions.set(stored.id, this.#order.length - 1);
    }

    this.#byId.set(stored.id, stored);

    return cloneDream(stored);
  }

  /**
   * Returns shallow clones of stored dreams in insertion order.
   */
  list(): Dream[] {
    return this.#order
      .map((id) => this.#byId.get(id))
      .filter((dream): dream is StoredDream => dream !== undefined)
      .map((dream) => cloneDream(dream));
  }

  /**
   * Retrieves a single dream by identifier.
   */
  get(id: UUID): Dream | null {
    const dream = this.#byId.get(id);
    return dream ? cloneDream(dream) : null;
  }

  /**
   * Removes all stored dreams and resets indices.
   */
  clear(): void {
    this.#order = [];
    this.#byId.clear();
    this.#positions.clear();
  }

  /**
   * Returns the number of stored dreams without allocating copies.
   */
  count(): number {
    return this.#byId.size;
  }

  /**
   * Removes a dream from the store. Adjusts the insertion order bookkeeping so
   * subsequent listings remain deterministic.
   */
  remove(id: UUID): boolean {
    const position = this.#positions.get(id);
    if (position === undefined) {
      return false;
    }

    this.#positions.delete(id);
    this.#byId.delete(id);
    this.#order.splice(position, 1);

    for (let index = position; index < this.#order.length; index += 1) {
      const dreamId = this.#order[index];
      if (dreamId !== undefined) {
        this.#positions.set(dreamId, index);
      }
    }

    return true;
  }
}

/**
 * In-memory implementation of {@link DreamRepository}. Provides deterministic ordering and defensive
 * copies so callers cannot mutate the store accidentally. The repository is synchronous by design to
 * keep tests lightweight; asynchronous adapters can wrap the interface when persistence moves to a
 * database.
 */
export class InMemoryDreamRepository implements DreamRepository {
  #store = new InMemoryDreamStore();

  save(dream: Dream): Dream {
    return this.#store.add(dream);
  }

  list(): Dream[] {
    return this.#store.list();
  }

  findById(id: UUID): Dream | null {
    return this.#store.get(id);
  }

  delete(id: UUID): boolean {
    return this.#store.remove(id);
  }

  clear(): void {
    this.#store.clear();
  }

  count(): number {
    return this.#store.count();
  }
}
