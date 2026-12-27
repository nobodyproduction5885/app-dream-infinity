/**
 * Normalises the provided sparse vector so that finite values add up to 1 when possible.
 * Any non-finite number (NaN or ±Infinity) is treated as 0 to avoid propagating
 * invalid values through subsequent calculations. If every value is zero or non-finite,
 * the vector is returned unchanged and downstream consumers can decide on their own
 * fallback behaviour.
 */
export function normalize<T extends Record<string, number>>(vector: T): T {
  const entries = Object.entries(vector);

  let total = 0;
  for (const [, value] of entries) {
    if (Number.isFinite(value)) {
      total += value;
    }
  }

  const denominator = total === 0 ? 1 : total;
  return Object.fromEntries(
    entries.map(([key, value]) => [key, Number.isFinite(value) ? value / denominator : 0]),
  ) as T;
}

/**
 * Computes the cosine similarity between two sparse vectors. The calculation considers
 * the union of all keys from both vectors so that dimensions present in only one input
 * still contribute to the magnitude of the other, producing a symmetric and bounded
 * result.
 */
export function cosine(a: Record<string, number>, b: Record<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;

  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const rawX = a[key];
    const rawY = b[key];
    const x = typeof rawX === 'number' && Number.isFinite(rawX) ? rawX : 0;
    const y = typeof rawY === 'number' && Number.isFinite(rawY) ? rawY : 0;

    dot += x * y;
    normA += x * x;
    normB += y * y;
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }

  const similarity = dot / Math.sqrt(normA * normB);
  if (!Number.isFinite(similarity)) {
    return 0;
  }

  return similarity;
}
