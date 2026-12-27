import type { Dream, UUID } from '@infinity/shared';

/**
 * Persistence abstraction for dream entities. Concrete implementations can range from in-memory
 * stores to database-backed repositories. The interface stays synchronous to mirror the existing
 * behaviour; async wrappers can adapt it when moving to external persistence later.
 */
export interface DreamRepository {
  save(dream: Dream): Dream;
  list(): Dream[];
  findById(id: UUID): Dream | null;
  delete(id: UUID): boolean;
  clear(): void;
  count(): number;
}
