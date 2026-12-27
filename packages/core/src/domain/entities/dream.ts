import type { Dream } from '@infinity/shared';

/**
 * Normalises dream payloads according to the invariants required by the domain. Strings are trimmed,
 * tags are deduplicated, and non-finite vector values are coerced to zero to keep similarity math
 * stable.
 */
export function normalizeDream(dream: Dream): Dream {
  const id = dream.id?.trim();
  const userId = dream.userId?.trim();
  const title = dream.title?.trim();
  const text = dream.text?.trim();

  if (!id) {
    throw new Error('Dream id must be a non-empty string');
  }
  if (!userId) {
    throw new Error('Dream userId must be a non-empty string');
  }
  if (!title) {
    throw new Error('Dream title must be a non-empty string');
  }
  if (!text) {
    throw new Error('Dream text must be a non-empty string');
  }

  return {
    ...dream,
    id,
    userId,
    title,
    text,
    tags: sanitizeTags(dream.tags),
    vector: sanitizeVector(dream.vector),
  };
}

/**
 * Normalises tag values by trimming whitespace, dropping empty entries, and deduplicating in a
 * case-insensitive manner.
 *
 * @param tags - Raw tags supplied alongside the dream payload.
 * @returns A cleaned list or `undefined` when no valid tags remain.
 */
export function sanitizeTags(tags: Dream['tags']): string[] | undefined {
  if (!tags) {
    return undefined;
  }

  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const rawTag of tags) {
    const trimmed = rawTag.trim();
    if (trimmed.length === 0) {
      continue;
    }

    const key = trimmed.toLowerCase();
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    cleaned.push(trimmed);
  }

  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Creates a defensive copy of the vector while coercing non-finite numbers to zero so later math
 * stays stable.
 *
 * @param vector - Vector to sanitise.
 * @returns A new vector with invalid entries replaced by `0`.
 */
export function sanitizeVector(vector: Dream['vector']): Dream['vector'] {
  return Object.fromEntries(
    Object.entries(vector).map(([key, value]) => [key, Number.isFinite(value) ? value : 0]),
  ) as Dream['vector'];
}
