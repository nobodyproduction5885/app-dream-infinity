import type { DreamPrivacy } from '@infinity/shared';

import sampleJson from './sample.json';

/**
 * Representation of a dream entry inside {@link sampleJson}. Each entry mirrors the API contract so
 * seed utilities can hydrate the in-memory store without additional mapping.
 */
export interface SampleDream {
  id: string;
  userId: string;
  t: string;
  title: string;
  text: string;
  vector: Record<string, number>;
  tags: string[];
  privacy: DreamPrivacy;
}

/**
 * Static dataset bundled with the repository. The explicit cast keeps downstream consumers type
 * safe while avoiding runtime transformation costs.
 */
export const sample = sampleJson as SampleDream[];
