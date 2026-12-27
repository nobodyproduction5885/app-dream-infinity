/**
 * Unit tests for the shared math helpers. These suites operate on intentionally small vectors so
 * regressions in edge-case handling (NaN, Infinity) surface quickly without relying on fixtures.
 */
import { describe, expect, it } from 'vitest';
import { cosine, normalize } from '@infinity/shared';

describe('normalize', () => {
  it('ignores non-finite values when normalising', () => {
    const vector = normalize({
      finite: 2,
      zero: 0,
      nan: Number.NaN,
      infinite: Number.POSITIVE_INFINITY,
    });

    expect(vector.finite).toBeCloseTo(1);
    expect(vector.zero).toBe(0);
    expect(vector.nan).toBe(0);
    expect(vector.infinite).toBe(0);
  });
});

describe('cosine', () => {
  it('accounts for dimensions present in only one vector', () => {
    const a = { shared: 1 };
    const b = { shared: 1, extra: 1 };

    expect(cosine(a, b)).toBeCloseTo(1 / Math.sqrt(2));
    expect(cosine(b, a)).toBeCloseTo(1 / Math.sqrt(2));
  });

  it('returns zero when one vector has no magnitude', () => {
    expect(cosine({ x: 0 }, { y: 0 })).toBe(0);
  });

  it('treats non-finite dimensions as zero', () => {
    const a = { stable: 1, unstable: Number.NaN };
    const b = { stable: 1, unstable: Number.POSITIVE_INFINITY };

    expect(cosine(a, b)).toBeCloseTo(1);
  });
});

// TODO - (info) Add coverage for extremely sparse vectors once high-dimensional embeddings land.
