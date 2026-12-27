import { describe, expect, it } from 'vitest';
import { normalizeDream, sanitizeTags, sanitizeVector } from '@infinity/core';
import type { ArchetypeVector, Dream } from '@infinity/shared';

const emptyVector: ArchetypeVector = {
  Flight: 0,
  Water: 0,
  Fire: 0,
  House: 0,
  Stranger: 0,
  Chase: 0,
  Falling: 0,
  Portal: 0,
  Light: 0,
  Shadow: 0,
  Animal: 0,
  Child: 0,
  Divine: 0,
  Ocean: 0,
  Mountain: 0,
  Forest: 0,
  City: 0,
  Sky: 0,
  Depth: 0,
  Birth: 0,
  Death: 0,
  Love: 0,
};

const withVector = (overrides: Partial<ArchetypeVector>): ArchetypeVector => ({
  ...emptyVector,
  ...overrides,
});

const baseDream: Dream = {
  id: 'dream-1',
  userId: 'user-1',
  t: new Date('2024-01-01T00:00:00Z').toISOString(),
  title: 'Starlit forest',
  text: 'Walking through a glowing forest.',
  vector: withVector({ Forest: 1 }),
  privacy: 'private',
  tags: ['forest'],
};

describe('dream normalizer', () => {
  it('trims and validates required dream fields', () => {
    const normalized = normalizeDream({
      ...baseDream,
      id: '  dream-1  ',
      userId: '\tuser-1\n',
      title: '  Starlit forest  ',
      text: '\nWalking through a glowing forest.\n',
      tags: ['  forest  '],
    });

    expect(normalized.id).toBe('dream-1');
    expect(normalized.userId).toBe('user-1');
    expect(normalized.title).toBe('Starlit forest');
    expect(normalized.text).toBe('Walking through a glowing forest.');
    expect(normalized.tags).toEqual(['forest']);
  });

  it('throws for missing required fields', () => {
    expect(() => normalizeDream({ ...baseDream, id: '' })).toThrow(
      'Dream id must be a non-empty string',
    );
    expect(() => normalizeDream({ ...baseDream, userId: ' ' })).toThrow(
      'Dream userId must be a non-empty string',
    );
    expect(() => normalizeDream({ ...baseDream, title: '' })).toThrow(
      'Dream title must be a non-empty string',
    );
    expect(() => normalizeDream({ ...baseDream, text: '' })).toThrow(
      'Dream text must be a non-empty string',
    );
  });
});

describe('tag sanitisation', () => {
  it('drops duplicates and blanks while preserving order of first occurrences', () => {
    const tags = sanitizeTags(['  portal  ', 'PORTAL', 'shadow', '  ', 'Shadow']);
    expect(tags).toEqual(['portal', 'shadow']);
  });

  it('returns undefined when no tags remain after cleaning', () => {
    expect(sanitizeTags(['  ', '\t'])).toBeUndefined();
    expect(sanitizeTags(undefined)).toBeUndefined();
  });
});

describe('vector sanitisation', () => {
  it('coerces non-finite numbers to zero while copying values', () => {
    const sanitized = sanitizeVector(
      withVector({
        Fire: Number.NaN,
        Water: Number.POSITIVE_INFINITY,
        Depth: 0.5,
      }),
    );
    expect(sanitized).toMatchObject({ Fire: 0, Water: 0, Depth: 0.5 });
  });

  it('does not mutate the input vector', () => {
    const vector = withVector({ Fire: 1 });
    const sanitized = sanitizeVector(vector);
    sanitized.Fire = 5;
    expect(vector.Fire).toBe(1);
  });
});
