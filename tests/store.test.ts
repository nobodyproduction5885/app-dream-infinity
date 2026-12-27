/**
 * Exhaustive unit tests for the in-memory dream store. Ensures immutability guarantees and data
 * hygiene hold as more modules write to the storage layer.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDreamModule, type DreamApplication } from '@infinity/core';
import type { Dream } from '@infinity/shared';

describe('dream store', () => {
  let dreams: DreamApplication;
  let baseDream: Dream;

  beforeEach(() => {
    dreams = createDreamModule().application;
    baseDream = {
      id: 'dream-1',
      userId: 'user-1',
      t: new Date('2024-01-01T00:00:00Z').toISOString(),
      title: 'First Dream',
      text: 'A vivid flight over the ocean.',
      vector: dreams.vectorize('Flying across the ocean'),
      privacy: 'private',
      tags: ['ocean', 'flight'],
    };
  });

  afterEach(() => {
    dreams.clearDreams();
  });

  /** Verifies consumers receive defensive copies to keep the store immutable. */
  it('returns deep copies of stored dreams to prevent accidental mutation', () => {
    dreams.saveDream(baseDream);

    const snapshot = dreams.listDreams();
    snapshot.push({
      ...baseDream,
      id: 'another',
    });
    expect(dreams.listDreams()).toHaveLength(1);

    const [dream] = snapshot;
    if (!dream) {
      throw new Error('Expected dream to be present');
    }

    dream.title = 'Mutated';
    dream.vector.Flight = 999;
    dream.tags?.push('intrusion');

    const [stored] = dreams.listDreams();
    expect(stored).toBeDefined();
    expect(stored?.title).toBe(baseDream.title);
    expect(stored?.vector.Flight).toBe(baseDream.vector.Flight);
    expect(stored?.tags).toEqual(baseDream.tags);
  });

  it('retrieves dreams by id using the index', () => {
    dreams.saveDream(baseDream);

    const retrieved = dreams.findDream(baseDream.id);
    expect(retrieved).not.toBeNull();
    expect(retrieved).not.toBe(baseDream);
    expect(retrieved).toEqual(baseDream);
    expect(dreams.findDream('missing')).toBeNull();
  });

  it('guards against external mutation of the input dream', () => {
    const mutableDream: Dream = {
      ...baseDream,
      id: 'dream-mutable',
      title: 'Mutable',
      vector: { ...baseDream.vector },
      tags: baseDream.tags ? [...baseDream.tags] : undefined,
    };

    dreams.saveDream(mutableDream);
    mutableDream.title = 'Tampered';
    mutableDream.vector.Fire = 999;

    const stored = dreams.findDream('dream-mutable');
    expect(stored?.title).toBe('Mutable');
    expect(stored?.vector.Fire).not.toBe(999);
  });

  it('validates required dream fields', () => {
    expect(() =>
      dreams.saveDream({
        ...baseDream,
        id: '   ',
      }),
    ).toThrow('Dream id must be a non-empty string');

    expect(() =>
      dreams.saveDream({
        ...baseDream,
        id: 'valid-id',
        userId: '',
      }),
    ).toThrow('Dream userId must be a non-empty string');
  });

  it('replaces existing dreams that share the same id', () => {
    dreams.saveDream(baseDream);

    const updatedDream: Dream = {
      ...baseDream,
      title: 'Updated Title',
      tags: ['updated'],
      vector: { ...baseDream.vector, Flight: baseDream.vector.Flight + 1 },
    };

    dreams.saveDream(updatedDream);

    const retrieved = dreams.findDream(baseDream.id);
    expect(retrieved).not.toBeNull();
    expect(retrieved?.title).toBe('Updated Title');
    expect(retrieved?.tags).toEqual(['updated']);
    expect(retrieved?.vector.Flight).toBe(updatedDream.vector.Flight);
  });

  it('sanitizes tags and vector values', () => {
    const noisyDream: Dream = {
      ...baseDream,
      id: 'dream-noisy',
      tags: ['  Portal  ', 'portal', 'PORTAL', ''],
      vector: { ...baseDream.vector, Water: Number.NaN },
    };

    dreams.saveDream(noisyDream);

    const stored = dreams.findDream('dream-noisy');
    expect(stored?.tags).toEqual(['Portal']);
    expect(stored?.vector.Water).toBe(0);
  });

  it('clears stored dreams', () => {
    dreams.saveDream(baseDream);
    expect(dreams.listDreams()).toHaveLength(1);
    expect(dreams.countDreams()).toBe(1);

    dreams.clearDreams();
    expect(dreams.listDreams()).toHaveLength(0);
    expect(dreams.countDreams()).toBe(0);
    expect(dreams.findDream(baseDream.id)).toBeNull();
  });
});

// TODO - (info) Assert concurrent writes once the store moves behind an async persistence boundary.
