import { Dream, SceneRecipe } from '@infinity/shared';

/**
 * Combines multiple dreams into a single {@link SceneRecipe} by aggregating their motif vectors
 * and deriving a colour palette and spatial weighting from the dominant archetypes.
 *
 * The fusion intentionally keeps the heuristic lightweight so responses remain fast inside the
 * in-memory demo environment while still producing visually rich summaries that the UI can render
 * without additional processing.
 *
 * @param dreams - Collection of dreams to fuse. Empty collections yield a minimal placeholder
 *   recipe.
 * @returns A scene recipe containing the top motifs, a derived RGB palette, and coarse spatial
 *   hints.
 */
export function fuseDreams(dreams: Dream[]): SceneRecipe {
  if (dreams.length === 0) {
    return { title: 'Empty', motifs: [], palette: [1, 1, 1], spatial: {} };
  }

  const sum: Record<string, number> = {};
  for (const dream of dreams) {
    for (const [key, value] of Object.entries(dream.vector)) {
      sum[key] = (sum[key] ?? 0) + Number(value);
    }
  }

  const motifs = Object.entries(sum)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([key]) => key);

  let r = 0.5;
  let g = 0.5;
  let b = 0.7;

  if (motifs.includes('Fire')) {
    r += 0.3;
    g -= 0.1;
  }
  if (motifs.includes('Water') || motifs.includes('Ocean')) {
    b += 0.2;
  }
  if (motifs.includes('Forest')) {
    g += 0.2;
  }

  const spatial = {
    sky: motifs.includes('Sky') || motifs.includes('Flight') ? 0.8 : 0.2,
    water: motifs.includes('Water') || motifs.includes('Ocean') ? 0.7 : 0.1,
    ground: 0.6,
  };

  return {
    title: 'Fused Dreamscape',
    motifs,
    palette: [Math.min(1, r), Math.min(1, g), Math.min(1, b)],
    spatial,
  };
}
