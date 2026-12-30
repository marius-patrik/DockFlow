import { z } from 'zod';

/** Zod boundary for blender.meshOperator (.agents/requirements/blender-editor.md):
 * every mesh operator variant, validated before the server executes it.
 * Split out of blender.ts so the router file stays under the size
 * ratchet; the MCP projection reads the same schema. */

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);

export const meshOperatorInput = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('extrudeFaces'),
    faceIndices: z.array(z.number().int().min(0)).max(100000),
    distance: z.number().finite(),
    individual: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('insetFaces'),
    faceIndices: z.array(z.number().int().min(0)).max(100000),
    thickness: z.number().finite().min(0),
  }),
  z.object({
    type: z.literal('subdivide'),
    faceIndices: z.array(z.number().int().min(0)).max(100000).optional(),
  }),
  z.object({
    type: z.literal('pokeFaces'),
    faceIndices: z.array(z.number().int().min(0)).max(100000),
  }),
  z.object({
    type: z.literal('triangulate'),
    faceIndices: z.array(z.number().int().min(0)).max(100000).optional(),
  }),
  z.object({
    type: z.literal('bridgeFaces'),
    faceA: z.number().int().min(0),
    faceB: z.number().int().min(0),
  }),
  z.object({
    type: z.literal('deleteFaces'),
    faceIndices: z.array(z.number().int().min(0)).max(100000),
  }),
  z.object({
    type: z.literal('deleteVertices'),
    vertexIndices: z.array(z.number().int().min(0)).max(100000),
  }),
  z.object({
    type: z.literal('flipNormals'),
    faceIndices: z.array(z.number().int().min(0)).max(100000).optional(),
  }),
  z.object({ type: z.literal('recalculateNormals') }),
  z.object({
    type: z.literal('mergeByDistance'),
    threshold: z.number().finite().min(0),
  }),
  z.object({
    type: z.literal('transformVertices'),
    vertexIndices: z.array(z.number().int().min(0)).max(100000),
    translation: vec3,
    proportionalRadius: z.number().finite().min(0).optional(),
    falloff: z.enum(['smooth', 'linear', 'constant', 'sharp']).optional(),
  }),
  z.object({
    type: z.literal('smoothVertices'),
    vertexIndices: z.array(z.number().int().min(0)).max(100000).optional(),
    factor: z.number().finite().min(0).max(1),
    repeat: z.number().int().min(1).max(100),
  }),
  z.object({
    type: z.literal('mirror'),
    axis: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    mergeThreshold: z.number().finite().min(0).optional(),
  }),
  z.object({ type: z.literal('shadeSmooth'), smooth: z.boolean() }),
  z.object({
    type: z.literal('bevelEdges'),
    edges: z
      .array(z.tuple([z.number().int().min(0), z.number().int().min(0)]))
      .min(1)
      .max(100000),
    width: z.number().finite().positive(),
    segments: z.number().int().min(1).max(16).optional(),
    profile: z.number().finite().min(0).max(1).optional(),
    clampOverlap: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('loopCut'),
    edge: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
    cuts: z.number().int().min(1).max(64).optional(),
    factor: z.number().finite().min(0).max(1).optional(),
    smoothness: z.number().finite().min(0).max(1).optional(),
    even: z.boolean().optional(),
    flipped: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('bevelVertices'),
    vertexIndices: z.array(z.number().int().min(0)).min(1).max(100000),
    width: z.number().finite().positive(),
    segments: z.number().int().min(1).max(16).optional(),
    profile: z.number().finite().min(0).max(1).optional(),
    clampOverlap: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('knifeCut'),
    points: z.array(vec3).min(2).max(1000),
    viewDirection: vec3.optional(),
    cutThrough: z.boolean().optional(),
    snap: z.enum(['none', 'vertex', 'midpoint']).optional(),
    snapDistance: z.number().finite().min(0).max(100).optional(),
    angleSnapDegrees: z.number().finite().min(0).max(180).optional(),
    axis: z
      .union([z.literal(0), z.literal(1), z.literal(2)])
      .nullable()
      .optional(),
  }),
  z.object({
    type: z.literal('bisect'),
    point: vec3,
    normal: vec3,
    fill: z.boolean().optional(),
    clearInner: z.boolean().optional(),
    clearOuter: z.boolean().optional(),
  }),
]);
