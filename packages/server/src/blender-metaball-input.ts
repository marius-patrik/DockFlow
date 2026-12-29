import { z } from 'zod';

/** Zod boundary for metaball data + operators (slice 8). */

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

export const metaballElementTypeInput = z.enum(['ball', 'capsule', 'plane', 'ellipsoid', 'cube']);

const elementInput = z.object({
  id: z.string().max(100).optional(),
  type: metaballElementTypeInput,
  co: vec3,
  rotation: vec3,
  radius: z.number().finite().min(0.001).max(100),
  stiffness: z.number().finite().min(0.01).max(10),
  size: vec3,
  negative: z.boolean(),
});

export const metaballInput = z.object({
  elements: z.array(elementInput).min(1).max(1000),
  threshold: z.number().finite().min(0.001).max(10),
  resolution: z.number().finite().min(0.005).max(2),
  renderResolution: z.number().finite().min(0.005).max(2),
  display: z.enum(['mesh', 'wire', 'bounds']),
});

const elementIndex = z.number().int().min(0).max(999);

export const metaballOperatorInput = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('addElement'),
    elementType: metaballElementTypeInput,
    co: vec3.optional(),
  }),
  z.object({ type: z.literal('deleteElement'), elementIndex }),
  z.object({ type: z.literal('duplicateElement'), elementIndex }),
  z.object({
    type: z.literal('setElementType'),
    elementIndex,
    elementType: metaballElementTypeInput,
  }),
  z.object({ type: z.literal('moveElement'), elementIndex, co: vec3 }),
]);
