import { z } from 'zod';

/** Zod boundary for curve data + operators (slice 7); kept out of
 * blender.ts so the router stays under the file-length ratchet. */

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

const curvePointInput = z.object({
  id: z.string().max(100).optional(),
  co: vec3,
  handleLeft: vec3.optional(),
  handleRight: vec3.optional(),
  handleType: z.enum(['free', 'aligned', 'vector', 'auto']),
  radius: z.number().finite().min(0).max(100),
  tilt: z.number().finite(),
  weight: z.number().finite().min(0).max(1000),
});

const splineInput = z.object({
  id: z.string().max(100).optional(),
  type: z.enum(['bezier', 'nurbs', 'poly']),
  cyclic: z.boolean(),
  order: z.number().int().min(2).max(6),
  useEndpoint: z.boolean(),
  points: z.array(curvePointInput).min(2).max(10000),
});

export const curveInput = z.object({
  splines: z.array(splineInput).min(1).max(1000),
  resolutionU: z.number().int().min(1).max(64),
  bevelDepth: z.number().finite().min(0).max(10),
  bevelResolution: z.number().int().min(0).max(32),
  extrudeDepth: z.number().finite().min(0).max(10),
  fillCaps: z.boolean(),
  twistMethod: z.enum(['minimum', 'zUp']),
});

const splineIndex = z.number().int().min(0).max(999);
const pointIndex = z.number().int().min(0).max(9999);

export const curveOperatorInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('subdivide'), splineIndex }),
  z.object({ type: z.literal('switchDirection'), splineIndex }),
  z.object({ type: z.literal('toggleCyclic'), splineIndex }),
  z.object({ type: z.literal('extrudePoint'), splineIndex, offset: vec3 }),
  z.object({ type: z.literal('deletePoint'), splineIndex, pointIndex }),
  z.object({
    type: z.literal('setHandleType'),
    splineIndex,
    pointIndex,
    handleType: z.enum(['free', 'aligned', 'vector', 'auto']),
  }),
  z.object({
    type: z.literal('convertSplineType'),
    splineIndex,
    splineType: z.enum(['bezier', 'nurbs', 'poly']),
  }),
  z.object({
    type: z.literal('setPointRadius'),
    splineIndex,
    pointIndex,
    radius: z.number().finite().min(0).max(100),
  }),
  z.object({
    type: z.literal('setPointTilt'),
    splineIndex,
    pointIndex,
    tilt: z.number().finite(),
  }),
  z.object({ type: z.literal('movePoint'), splineIndex, pointIndex, co: vec3 }),
  z.object({ type: z.literal('addSpline'), splineType: z.enum(['bezier', 'nurbs', 'poly']) }),
  z.object({ type: z.literal('deleteSpline'), splineIndex }),
]);
