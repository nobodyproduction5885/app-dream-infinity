import { sample, type SampleDream } from '@infinity/datasets';
import type { DreamApplication } from '@infinity/core';

/**
 * Configuration for the seed routine, allowing callers to force reloading fixtures even when data
 * already exists.
 */
export interface SeedOptions {
  force?: boolean;
}

/**
 * Populates the in-memory store with the bundled dataset. The vector for each dream is regenerated
 * so improvements to the embedding heuristics automatically cascade to seeds.
 *
 * @param options - Behaviour flags that influence seeding.
 * @param options.force - When `true`, reseeds even if dreams are already present.
 * @returns The number of dreams inserted into the store.
 */
export function seedDreams(app: DreamApplication, { force = false }: SeedOptions = {}): number {
  if (!force && app.countDreams() > 0) {
    return 0;
  }

  let inserted = 0;
  for (const entry of sample as SampleDream[]) {
    app.saveDream({
      ...entry,
      vector: app.vectorize(entry.text),
    });
    inserted += 1;
  }

  return inserted;
}
