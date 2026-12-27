/**
 * Integration-esque smoke tests that combine the embedding heuristic with cosine similarity to
 * ensure both modules continue working together as the lexicon evolves.
 */
import { describe, expect, it } from 'vitest';
import { embedTextDream } from '@infinity/embedding';
import { cosine } from '@infinity/shared';

describe('embedding similarity', () => {
  it('is higher for similar dreams', () => {
    const a = embedTextDream('I flew over water under bright sky');
    const b = embedTextDream('Flight above ocean, clouds like a portal');
    const c = embedTextDream('Walking in a city of buildings');

    expect(cosine(a, b)).toBeGreaterThan(cosine(a, c));
  });
});

// TODO - (info) Assert cross-language phrases once localisation data feeds the embedding lexicon.
