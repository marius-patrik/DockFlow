import { z } from 'zod';

/** Zod boundary for lattice data + operators (slice 11). */

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const interpolation = z.enum(['linear', 'cardinal', 'bspline']);
const resolution = z.number().int().min(2).max(64);

export const latticeInput = z
  .object({
    points: z.array(vec3).min(8).max(32768),
    resolutionU: resolution,
    resolutionV: resolution,
    resolutionW: resolution,
    interpolationU: interpolation,
    interpolationV: interpolation,
    interpolationW: interpolation,
    useOutside: z.boolean(),
  })
  .refine(
    (lattice) =>
      lattice.points.length === lattice.resolutionU * lattice.resolutionV * lattice.resolutionW,
    { message: 'Lattice points must fill the resolutionU x resolutionV x resolutionW grid' },
  );

const axis = z.enum(['u', 'v', 'w']);

export const latticeOperatorInput = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('movePoint'),
    pointIndex: z.number().int().min(0).max(32767),
    co: vec3,
  }),
  z.object({ type: z.literal('setResolution'), axis, count: resolution }),
  z.object({ type: z.literal('setInterpolation'), axis, interpolation }),
  z.object({ type: z.literal('setUseOutside'), useOutside: z.boolean() }),
  z.object({ type: z.literal('resetPoints') }),
  z.object({ type: z.literal('mirrorPoints'), axis }),
]);
