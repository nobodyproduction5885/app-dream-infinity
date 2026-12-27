import type { Dream } from '@infinity/shared';

/**
 * Mutable payload accepted when creating or updating a dream within the core module. The
 * vector component remains optional so callers can either provide their own embedding or rely on
 * the core vectorizer to generate one lazily.
 */
export type DreamDraft = Omit<Dream, 'vector'> & { vector?: Dream['vector'] };
