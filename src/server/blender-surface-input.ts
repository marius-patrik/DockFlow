import { z } from 'zod';

/** Zod boundary for NURBS surface data + operators (slice 10). */

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

export const surfacePresetInput = z.enum(['patch', 'cylinder', 'sphere', 'torus']);

export const surfaceInput = z
  .object({
    points: z
      .array(
        z.object({
          id: z.string().max(100).optional(),
          co: vec3,
          weight: z.number().finite().min(0.001).max(1000),
        }),
      )
      .min(4)
      .max(10000),
    pointsU: z.number().int().min(2).max(200),
    pointsV: z.number().int().min(2).max(200),
    orderU: z.number().int().min(2).max(6),
    orderV: z.number().int().min(2).max(6),
    cyclicU: z.boolean(),
    cyclicV: z.boolean(),
    endpointU: z.boolean(),
    endpointV: z.boolean(),
    resolutionU: z.number().int().min(1).max(64),
    resolutionV: z.number().int().min(1).max(64),
  })
  .refine((surface) => surface.points.length === surface.pointsU * surface.pointsV, {
    message: 'Surface points must fill the pointsU x pointsV control net',
  });

const pointIndex = z.number().int().min(0).max(9999);
const axis = z.enum(['u', 'v']);

export const surfaceOperatorInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('movePoint'), pointIndex, co: vec3 }),
  z.object({
    type: z.literal('setWeight'),
    pointIndex,
    weight: z.number().finite().min(0.001).max(1000),
  }),
  z.object({ type: z.literal('switchDirection'), axis: z.enum(['u', 'v', 'both']) }),
  z.object({ type: z.literal('toggleCyclic'), axis }),
  z.object({ type: z.literal('extrude'), axis }),
  z.object({ type: z.literal('subdivide'), axis }),
  z.object({ type: z.literal('deleteRow'), axis, index: z.number().int().min(0).max(199) }),
]);
