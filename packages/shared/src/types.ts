/** Unique identifier used across the private local journal. */
export type UUID = string;

/** Supported dimensions used by the local deterministic keyword vectorizer. */
export type ArchetypeKey =
  | 'Flight'
  | 'Water'
  | 'Fire'
  | 'House'
  | 'Stranger'
  | 'Chase'
  | 'Falling'
  | 'Portal'
  | 'Light'
  | 'Shadow'
  | 'Animal'
  | 'Child'
  | 'Divine'
  | 'Ocean'
  | 'Mountain'
  | 'Forest'
  | 'City'
  | 'Sky'
  | 'Depth'
  | 'Birth'
  | 'Death'
  | 'Love';

export type ArchetypeVector = Record<ArchetypeKey, number>;

/** Historical stored values; the local application normalizes new and edited records to private. */
export type DreamPrivacy = 'private' | 'shared' | 'public';

export interface Dream {
  id: UUID;
  userId: UUID;
  t: string;
  title: string;
  text: string;
  vector: ArchetypeVector;
  tags?: string[];
  privacy: DreamPrivacy;
}

/** Caller-controlled fields accepted when creating a local journal entry. */
export interface DreamCreateInput {
  title: string;
  text: string;
  tags?: string[];
}

/** Caller-controlled fields accepted when editing a local journal entry. */
export interface DreamUpdateInput {
  title?: string;
  text?: string;
  tags?: string[];
}

export interface DreamSearchResult {
  id: UUID;
  title: string;
  score: number;
  t: string;
}

export interface DreamSearchRequest {
  q?: string;
  limit?: number;
}

export interface DreamSearchResponseMeta {
  count: number;
  limit?: number;
  cacheHit: boolean;
  empty: boolean;
}

export interface DreamSearchResponse {
  query: string;
  results: DreamSearchResult[];
  meta: DreamSearchResponseMeta;
}

/** Deterministic generated creative recipe derived from user-selected entries. */
export interface SceneRecipe {
  title: string;
  motifs: string[];
  palette: number[];
  spatial: {
    sky?: number;
    water?: number;
    ground?: number;
  };
}

export interface FusionRequest {
  ids: UUID[];
}

export interface ErrorResponse {
  error: string;
}

export interface HealthResponse {
  ok: true;
}
