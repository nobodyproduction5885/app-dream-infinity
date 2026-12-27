import { ArchetypeKey, ArchetypeVector, normalize } from '@infinity/shared';

/**
 * Canonical ordering of archetype keys used to initialise vectors. Keeping the order centralised
 * ensures every consumer receives consistent dimensionality when embedding new text.
 */
const KEYS: readonly ArchetypeKey[] = [
  'Flight',
  'Water',
  'Fire',
  'House',
  'Stranger',
  'Chase',
  'Falling',
  'Portal',
  'Light',
  'Shadow',
  'Animal',
  'Child',
  'Divine',
  'Ocean',
  'Mountain',
  'Forest',
  'City',
  'Sky',
  'Depth',
  'Birth',
  'Death',
  'Love',
];

/**
 * Lightweight lexicon mapping archetypes to trigger terms. The heuristic prefers recall over
 * precision so downstream normalisation keeps the vector bounded.
 */
const lex: Record<ArchetypeKey, string[]> = {
  Flight: ['fly', 'flew', 'flying', 'levitate', 'soar', 'wings', 'float'],
  Water: ['water', 'river', 'lake', 'ocean', 'sea', 'pool', 'rain', 'wave'],
  Fire: ['fire', 'flame', 'burn', 'ember', 'ash', 'smoke'],
  House: ['house', 'home', 'room', 'door', 'window', 'attic', 'basement'],
  Stranger: ['stranger', 'unknown', 'figure', 'mask'],
  Chase: ['chase', 'run', 'pursue', 'escape', 'hide'],
  Falling: ['fall', 'fell', 'plummet', 'drop'],
  Portal: ['portal', 'doorway', 'gate', 'mirror', 'tunnel'],
  Light: ['light', 'sun', 'bright', 'glow', 'radiant', 'lamp'],
  Shadow: ['shadow', 'dark', 'night', 'gloom', 'eclipse'],
  Animal: ['animal', 'wolf', 'bird', 'cat', 'dog', 'serpent', 'horse'],
  Child: ['child', 'baby', 'son', 'daughter', 'kid'],
  Divine: ['angel', 'god', 'holy', 'sacred', 'prayer', 'temple'],
  Ocean: ['ocean', 'sea', 'tide', 'shore', 'coast'],
  Mountain: ['mountain', 'peak', 'summit', 'cliff'],
  Forest: ['forest', 'woods', 'tree', 'grove'],
  City: ['city', 'street', 'building', 'tower', 'traffic'],
  Sky: ['sky', 'cloud', 'heaven', 'stars'],
  Depth: ['deep', 'depth', 'abyss', 'cave'],
  Birth: ['birth', 'pregnant', 'born', 'new'],
  Death: ['death', 'dead', 'grave', 'funeral', 'coffin'],
  Love: ['love', 'kiss', 'embrace', 'marry', 'wedding'],
};

/**
 * Generates an {@link ArchetypeVector} from raw dream text by counting lexicon matches and
 * normalising the resulting sparse vector. This deterministic approach keeps the embedding package
 * self-contained and fast enough to run during requests without external dependencies.
 *
 * @param text - Dream narrative to embed.
 * @returns Normalised archetype vector representing the dream.
 */
export function embedTextDream(text: string): ArchetypeVector {
  const vector = Object.fromEntries(KEYS.map((key) => [key, 0.05])) as ArchetypeVector;

  const lower = text.toLowerCase();
  for (const key of KEYS) {
    for (const word of lex[key]) {
      if (lower.includes(word)) {
        vector[key] += 1;
      }
    }
  }

  return normalize(vector) as ArchetypeVector;
}
