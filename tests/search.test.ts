/**
 * Behavioural tests for the semantic search helper. These cases exercise ranking and defensive
 * validation without involving the HTTP layer so regressions surface quickly.
 */
import { describe, expect, it } from 'vitest';
import {
  CosineDreamSearchEngine,
  EmbeddingTextVectorizer,
  type DreamSearchEngine,
  type TextVectorizer,
} from '@infinity/core';
import type { Dream } from '@infinity/shared';

describe('topK', () => {
  const searchEngine: DreamSearchEngine = new CosineDreamSearchEngine();
  const vectorizer: TextVectorizer = new EmbeddingTextVectorizer();

  /**
   * Generates deterministic dream fixtures to keep search assertions focused on ordering logic
   * rather than on fixture plumbing.
   */
  const makeDream = (id: string, text: string): Dream => ({
    id,
    userId: 'user',
    t: new Date('2024-01-01T00:00:00Z').toISOString(),
    title: `Dream ${id}`,
    text,
    vector: vectorizer.vectorize(text),
    privacy: 'private',
    tags: [],
  });

  it('returns the top matches up to k results', () => {
    const dreams = [
      makeDream('1', 'a calm ocean under moonlight'),
      makeDream('2', 'soaring with wings over a forest'),
      makeDream('3', 'running from a shadowy figure through the city'),
    ];

    const results = searchEngine.search(vectorizer.vectorize('flying above the trees'), dreams, 2);
    expect(results).toHaveLength(2);
    expect(results[0]!.id).toBe('2');
    expect(results[1]!.id).toBe('1');
  });

  it('falls back gracefully when k is invalid', () => {
    const dreams = [
      makeDream('1', 'journey through fire'),
      makeDream('2', 'calm walk by the water'),
    ];

    const results = searchEngine.search(
      vectorizer.vectorize('walking by the ocean'),
      dreams,
      Number.NaN,
    );
    expect(results).toHaveLength(2);
    expect(results[0]!.id).toBe('2');
  });

  it('returns no results when k is zero or negative', () => {
    const dreams = [makeDream('1', 'chasing through corridors')];

    expect(searchEngine.search(vectorizer.vectorize('chase'), dreams, 0)).toHaveLength(0);
    expect(searchEngine.search(vectorizer.vectorize('chase'), dreams, -3)).toHaveLength(0);
  });

  it('keeps insertion order for ties after ranking', () => {
    const dreamA = makeDream('A', 'torch light flickers');
    const dreamB = makeDream('B', 'torch light flickers');
    const dreamC = makeDream('C', 'torch light flickers');

    const results = searchEngine.search(vectorizer.vectorize('torch light flickers'), [
      dreamA,
      dreamB,
      dreamC,
    ]);

    expect(results.map((entry) => entry.id)).toEqual(['A', 'B', 'C']);
  });

  it('caps processing to the requested limit while maintaining order', () => {
    const dreams = Array.from({ length: 20 }, (_, index) =>
      makeDream(String(index), 'wandering through ancient ruins'),
    );

    const results = searchEngine.search(vectorizer.vectorize('ancient ruins'), dreams, 5);
    expect(results).toHaveLength(5);
    expect(results.map((entry) => entry.id)).toEqual(['0', '1', '2', '3', '4']);
  });
});

// TODO - (info) Cover personalised scoring once per-user weighting ships in the core search module.
