import { z } from 'zod';

export const Archetype = z.enum([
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
]);

/** Historical stored values; local journal mutations normalize records to `private`. */
export const DreamPrivacySchema = z.enum(['private', 'shared', 'public']);

export const ArchetypeVectorSchema = z.partialRecord(Archetype, z.number());

export const ErrorSchema = z.object({
  error: z.string().min(1),
});

export const HealthSchema = z.object({
  ok: z.literal(true),
});

export const SceneRecipeSchema = z.object({
  title: z.string(),
  motifs: z.array(z.string()),
  palette: z.array(z.number()),
  spatial: z
    .object({
      sky: z.number().optional(),
      water: z.number().optional(),
      ground: z.number().optional(),
    })
    .partial()
    .default({}),
});

export const DreamSchema = z.object({
  id: z.string().trim().min(1),
  userId: z.string().trim().min(1),
  t: z.string().trim().min(1),
  title: z.string().trim().min(1),
  text: z.string().trim().min(1),
  vector: ArchetypeVectorSchema,
  tags: z.array(z.string().trim().min(1)).optional(),
  privacy: DreamPrivacySchema,
});

export const DreamListSchema = z.array(DreamSchema);

/** API callers control content only; identity, privacy, time, id, and vector are server-owned. */
export const DreamCreateSchema = z
  .object({
    title: z.string().trim().min(1),
    text: z.string().trim().min(1),
    tags: z.array(z.string().trim().min(1)).optional(),
  })
  .strict();

/** API callers may edit content only; the application regenerates derived vectors from text. */
export const DreamUpdateSchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    text: z.string().trim().min(1).optional(),
    tags: z.array(z.string().trim().min(1)).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one property must be provided',
  });

export const DreamSearchResultSchema = z.object({
  id: z.string().trim().min(1),
  title: z.string().trim().min(1),
  t: z.string().trim().min(1),
  score: z.number(),
});

export const FusionRequestSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1),
});

export const DreamSearchSchema = z.object({
  q: z.string().trim().optional(),
  limit: z.number().int().min(1).max(50).optional(),
});

export const DreamIdSchema = z.string().trim().min(1);

export const DreamIdParamsSchema = z.object({
  id: DreamIdSchema,
});

export const DreamSearchResponseSchema = z.object({
  query: z.string(),
  results: z.array(DreamSearchResultSchema),
  meta: z.object({
    count: z.number().int().min(0),
    limit: z.number().int().min(1).max(50).optional(),
    cacheHit: z.boolean(),
    empty: z.boolean(),
  }),
});
