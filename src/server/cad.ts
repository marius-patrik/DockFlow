import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { cadDesigns } from '../db/schema';
import { evaluateAssembly, explodeAssembly } from '../lib/cad/assembly';
import { resolveDesignParameters } from '../lib/cad/resolve-design-parameters';
import {
  nestFlatPattern,
  SHEET_METAL_RULE_LIBRARY,
  sheetMetalFlatPattern,
} from '../lib/cad/sheet-metal';
import { solveSketch } from '../lib/cad/solve-sketch';
import type {
  CadConstraint,
  CadDesign,
  CadMassProperties,
  CadRecomputeResult,
} from '../lib/cad-types';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { cadKernelInstalled, callCadKernel } from './cad-kernel';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * CAD editor (Fusion parity, docs/plans/fusion360-editor.md): design
 * documents persist per account; all geometry runs in the OCCT kernel
 * worker. Every procedure is auto-exposed as an MCP tool
 * (dockflow_cad_*), so agents get exactly the human's control.
 */

const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
const MAX_STEP_BASE64 = 96 * 1024 * 1024;

const num = z.number().finite().min(-1e6).max(1e6);
const entityInput = z.discriminatedUnion('type', [
  z.object({ type: z.literal('line'), x1: num, y1: num, x2: num, y2: num }),
  z.object({
    type: z.literal('arc'),
    x1: num,
    y1: num,
    xm: num,
    ym: num,
    x2: num,
    y2: num,
  }),
  z.object({ type: z.literal('circle'), cx: num, cy: num, r: num.positive() }),
]);
const pointRefInput = z.object({
  entity: z.number().int().min(0).max(9999),
  point: z.enum(['start', 'end', 'mid', 'center']),
});
const entityIndex = z.number().int().min(0).max(9999);
const constraintId = z.string().min(1).max(100);
const driven = z.boolean().optional();
const constraintInput = z.discriminatedUnion('kind', [
  z.object({ id: constraintId, kind: z.literal('coincident'), a: pointRefInput, b: pointRefInput }),
  z.object({
    id: constraintId,
    kind: z.literal('pointOnObject'),
    point: pointRefInput,
    entity: entityIndex,
  }),
  z.object({ id: constraintId, kind: z.literal('collinear'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('concentric'), a: entityIndex, b: entityIndex }),
  z.object({
    id: constraintId,
    kind: z.literal('midpoint'),
    point: pointRefInput,
    entity: entityIndex,
  }),
  z.object({ id: constraintId, kind: z.literal('tangent'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('equal'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('parallel'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('perpendicular'), a: entityIndex, b: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('horizontal'), entity: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('vertical'), entity: entityIndex }),
  z.object({ id: constraintId, kind: z.literal('fix'), point: pointRefInput, x: num, y: num }),
  z.object({
    id: constraintId,
    kind: z.literal('symmetry'),
    a: pointRefInput,
    b: pointRefInput,
    axis: entityIndex,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('distance'),
    a: pointRefInput,
    b: pointRefInput,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('distanceX'),
    a: pointRefInput,
    b: pointRefInput,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('distanceY'),
    a: pointRefInput,
    b: pointRefInput,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('length'),
    entity: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('radius'),
    entity: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('diameter'),
    entity: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('angle'),
    a: entityIndex,
    b: entityIndex,
    value: num,
    driven,
  }),
  z.object({
    id: constraintId,
    kind: z.literal('pointLineDistance'),
    point: pointRefInput,
    entity: entityIndex,
    value: num,
    driven,
  }),
]);
const featureId = z.string().min(1).max(100);
const featureName = z.string().trim().min(1).max(200);
const operation = z.enum(['new', 'join', 'cut', 'intersect']);
const edgeSelector = z.enum(['all', 'vertical', 'horizontal']);
const vec3 = z.tuple([num, num, num]);
const solidBase = {
  id: featureId,
  name: featureName,
  suppressed: z.boolean().optional(),
  expressions: z.record(z.string().max(50), z.string().max(500)).optional(),
};
const sheetEdge = z.enum(['north', 'south', 'east', 'west']);
const featureInput = z.discriminatedUnion('kind', [
  z.object({
    id: featureId,
    kind: z.literal('sketch'),
    name: featureName,
    plane: z.literal('XY'),
    planeId: featureId.optional(),
    entities: z.array(entityInput).max(10000),
    constraints: z.array(constraintInput).max(10000).optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('extrude'),
    sketchId: featureId,
    depth: num.refine((value) => value !== 0, 'depth must be non-zero'),
    extent: z.enum(['distance', 'symmetric', 'two-sided', 'through-all', 'to-object']).optional(),
    depth2: num.optional(),
    targetZ: num.optional(),
    thinWall: num.optional(),
    thinSide: z.enum(['inside', 'outside', 'both']).optional(),
    taperAngle: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('revolve'),
    sketchId: featureId,
    axis: z.enum(['x', 'y']),
    angle: num,
    symmetric: z.boolean().optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('primitive'),
    shape: z.enum(['box', 'cylinder', 'sphere', 'cone', 'torus']),
    size: vec3,
    origin: vec3,
    operation,
  }),
  z.object({ ...solidBase, kind: z.literal('fillet'), radius: num, edges: edgeSelector }),
  z.object({
    ...solidBase,
    kind: z.literal('chamfer'),
    distance: num,
    distance2: num.optional(),
    edges: edgeSelector,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('shell'),
    thickness: num,
    direction: z.enum(['inside', 'outside']).optional(),
    openFaces: z.enum(['top', 'bottom', 'top-bottom', 'none']),
  }),
  z.object({ ...solidBase, kind: z.literal('draft'), angle: num }),
  z.object({
    ...solidBase,
    kind: z.literal('hole'),
    position: z.tuple([num, num]),
    diameter: num,
    depth: num,
    throughAll: z.boolean().optional(),
    holeType: z.enum(['simple', 'counterbore', 'countersink', 'spotface']),
    counterboreDiameter: num.optional(),
    counterboreDepth: num.optional(),
    countersinkDiameter: num.optional(),
    countersinkAngle: num.optional(),
    drillPointAngle: num.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('mirror'),
    plane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('pattern'),
    patternType: z.enum(['rectangular', 'circular']),
    counts: z.tuple([z.number().int(), z.number().int(), z.number().int()]).optional(),
    spacing: vec3.optional(),
    count: z.number().int().optional(),
    totalAngle: num.optional(),
    axis: z.enum(['x', 'y', 'z']).optional(),
    suppressedInstances: z.array(z.number().int().min(0).max(100000)).max(10000).optional(),
  }),
  z.object({ ...solidBase, kind: z.literal('scale'), factors: vec3, origin: vec3 }),
  z.object({
    ...solidBase,
    kind: z.literal('move'),
    translation: vec3,
    rotationAxis: z.enum(['x', 'y', 'z']).optional(),
    rotationAngle: num.optional(),
    copy: z.boolean().optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('sweep'),
    sketchId: featureId,
    path: z.array(vec3).min(2).max(1000),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('loft'),
    sections: z
      .array(z.object({ sketchId: featureId, z: num, scale: num.optional() }))
      .min(2)
      .max(100),
    ruled: z.boolean().optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('coil'),
    radius: num,
    endRadius: num.optional(),
    height: num,
    revolutions: num,
    sectionDiameter: num,
    sectionShape: z.enum(['circle', 'square']).optional(),
    handedness: z.enum(['right', 'left']).optional(),
    origin: vec3,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('pipe'),
    path: z.array(vec3).min(2).max(1000),
    diameter: num,
    hollowThickness: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('split'),
    plane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
    keep: z.enum(['both', 'positive', 'negative']),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('constructionPlane'),
    mode: z.enum(['offset', 'angle', 'three-points', 'midplane']),
    basePlane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
    offset2: num.optional(),
    angle: num.optional(),
    rotationAxis: z.enum(['x', 'y', 'z']).optional(),
    points: z.tuple([vec3, vec3, vec3]).optional(),
    visible: z.boolean().optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('constructionAxis'),
    mode: z.enum(['two-points', 'origin', 'direction']),
    origin: vec3,
    end: vec3.optional(),
    axis: z.enum(['x', 'y', 'z']).optional(),
    visible: z.boolean().optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('constructionPoint'),
    position: vec3,
    visible: z.boolean().optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('surfaceExtrude'),
    sketchId: featureId,
    depth: num,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('surfaceRevolve'),
    sketchId: featureId,
    axis: z.enum(['x', 'y']),
    angle: num,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('surfaceLoft'),
    sections: z
      .array(z.object({ sketchId: featureId, z: num, scale: num.optional() }))
      .min(2)
      .max(100),
    ruled: z.boolean().optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('patch'),
    sketchId: featureId,
    z: num,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('offsetSurface'),
    distance: num,
    flip: z.boolean().optional(),
  }),
  z.object({ ...solidBase, kind: z.literal('reverseNormal') }),
  z.object({ ...solidBase, kind: z.literal('stitch'), tolerance: num }),
  z.object({ ...solidBase, kind: z.literal('unstitch') }),
  z.object({
    ...solidBase,
    kind: z.literal('thicken'),
    thickness: num,
    side: z.enum(['inside', 'outside', 'both']).optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('rib'),
    sketchId: featureId,
    ribType: z.enum(['rib', 'web']).optional(),
    thickness: num,
    depth: num,
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('offsetFace'),
    face: z.enum(['top', 'bottom']),
    distance: num,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('replaceFace'),
    face: z.enum(['top', 'bottom']),
    targetZ: num,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('splitFace'),
    plane: z.enum(['XY', 'XZ', 'YZ']),
    offset: num,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('flange'),
    sketchId: featureId,
    thickness: num.optional(),
    operation,
  }),
  z.object({
    ...solidBase,
    kind: z.literal('edgeFlange'),
    edges: z.array(sheetEdge).min(1).max(4),
    height: num,
    angle: num.optional(),
    bendRadius: num.optional(),
    thickness: num.optional(),
    bendPosition: z.enum(['inside', 'outside', 'tangent']).optional(),
    reliefWidth: num.optional(),
    cornerTreatment: z.enum(['miter', 'overlap']).optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('hem'),
    edge: sheetEdge,
    hemType: z.enum(['closed', 'open', 'teardrop', 'rolled']),
    length: num,
    bendRadius: num.optional(),
    thickness: num.optional(),
    reliefWidth: num.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('contourFlange'),
    edge: sheetEdge,
    profile: z
      .array(z.tuple([num, num]))
      .min(2)
      .max(1000),
    thickness: num.optional(),
    reliefWidth: num.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('bend'),
    edge: sheetEdge,
    distanceFromEdge: num,
    angle: num.optional(),
    bendRadius: num.optional(),
    thickness: num.optional(),
    reliefWidth: num.optional(),
  }),
  z.object({
    ...solidBase,
    kind: z.literal('punch'),
    shape: z.enum(['circle', 'slot', 'rectangle']),
    position: z.tuple([num, num]),
    diameter: num,
    size: num.optional(),
    cornerRadius: num.optional(),
  }),
  z.object({ ...solidBase, kind: z.literal('unfold') }),
]);
const transformInput = z.object({ translation: vec3, rotation: vec3 });
const designInput = z
  .object({
    componentDefinitions: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          features: z.array(featureInput).max(1000).optional(),
          externalDesignId: z.number().int().positive().optional(),
          deriveFeatureIds: z.array(featureId).max(1000).optional(),
        }),
      )
      .max(200)
      .optional(),
    components: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          definitionId: featureId,
          parentId: featureId.optional(),
          transform: transformInput,
          grounded: z.boolean().optional(),
          suppressed: z.boolean().optional(),
          phantom: z.boolean().optional(),
        }),
      )
      .max(200)
      .optional(),
    joints: z
      .array(
        z.object({
          id: featureId,
          name: featureName,
          type: z.enum([
            'rigid',
            'revolute',
            'slider',
            'cylindrical',
            'pin-slot',
            'planar',
            'ball',
          ]),
          parentInstanceId: featureId,
          childInstanceId: featureId,
          origin: vec3,
          axis: vec3,
          slotDirection: vec3.optional(),
          offset: transformInput,
          values: vec3,
          limits: z
            .array(
              z.object({
                min: num.optional(),
                max: num.optional(),
                rest: num.optional(),
              }),
            )
            .max(3)
            .optional(),
          stiffness: num.min(0).optional(),
          damping: num.min(0).optional(),
          suppressed: z.boolean().optional(),
        }),
      )
      .max(500)
      .optional(),
    motionLinks: z
      .array(
        z.object({
          id: featureId,
          driverJointId: featureId,
          drivenJointId: featureId,
          ratio: num,
          offset: num.optional(),
        }),
      )
      .max(200)
      .optional(),
    version: z.literal(1),
    units: z.literal('mm'),
    sheetMetalRule: z
      .object({
        name: z.string().trim().min(1).max(200),
        material: z.string().trim().min(1).max(200),
        thickness: num.positive(),
        bendRadius: num.positive(),
        kFactor: num.min(0).max(1),
        reliefShape: z.enum(['rectangular', 'round', 'tear']),
        reliefWidth: num.min(0),
        reliefDepth: num.min(0),
        density: num.positive(),
      })
      .optional(),
    parameters: z
      .array(
        z.object({
          name: z
            .string()
            .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'parameter name must be an identifier')
            .max(100),
          value: num,
          expression: z.string().max(500).optional(),
          comment: z.string().max(500).optional(),
        }),
      )
      .max(1000)
      .optional(),
    features: z.array(featureInput).max(1000),
  })
  .refine((doc) => Buffer.byteLength(JSON.stringify(doc), 'utf8') <= MAX_DOCUMENT_BYTES, {
    message: 'CAD document exceeds 4 MB',
  });

function toClient(row: typeof cadDesigns.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    document: row.document as CadDesign,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function kernel<T>(request: Record<string, unknown>): Promise<T> {
  if (!cadKernelInstalled()) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'CAD kernel (OCCT) is not installed on the server yet',
    });
  }
  try {
    return await callCadKernel<T>(request);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'CAD kernel error',
    });
  }
}

/**
 * Solve every constrained sketch before the kernel sees it, so driving
 * dimensions drive the solid. A conflicting sketch is a named error
 * listing the offending constraints; redundant constraints solve fine.
 */
function prepareDesign(document: CadDesign): CadDesign {
  let resolved: CadDesign;
  try {
    resolved = resolveDesignParameters(document);
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'CAD parameter error',
    });
  }
  const solveFeatures = (features: CadDesign['features']) =>
    features.map((feature) => {
      if (feature.kind !== 'sketch' || !feature.constraints?.length) return feature;
      const result = solveSketch(feature.entities, feature.constraints as CadConstraint[]);
      if (!result.solved) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Sketch ${feature.name} has conflicting constraints: ${result.conflictingConstraintIds.join(', ')}`,
        });
      }
      return { ...feature, entities: result.entities };
    });
  return {
    ...resolved,
    features: solveFeatures(resolved.features),
    componentDefinitions: resolved.componentDefinitions?.map((definition) => ({
      ...definition,
      features: definition.features ? solveFeatures(definition.features) : undefined,
    })),
  };
}

/**
 * Assembly expansion (parity §8): evaluate hierarchy + joints, resolve
 * external/derived definitions from the account's saved designs (so
 * source edits propagate), and build the kernel instance list. The
 * root feature program joins as a grounded body when it has solids.
 */
async function assemblyRequest(userId: string, document: CadDesign) {
  const prepared = prepareDesign(document);
  const evaluation = evaluateAssembly(prepared);
  const definitions = new Map(
    (prepared.componentDefinitions ?? []).map((definition) => [definition.id, definition]),
  );
  const resolvedFeatures = new Map<string, CadDesign['features']>();
  for (const definition of definitions.values()) {
    if (definition.externalDesignId !== undefined) {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(cadDesigns)
        .where(and(eq(cadDesigns.id, definition.externalDesignId), eq(cadDesigns.userId, userId)))
        .limit(1);
      if (!row)
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: `External component design ${definition.externalDesignId} not found`,
        });
      const source = prepareDesign(row.document as CadDesign);
      resolvedFeatures.set(
        definition.id,
        definition.deriveFeatureIds
          ? source.features.filter((feature) => definition.deriveFeatureIds?.includes(feature.id))
          : source.features,
      );
    } else {
      resolvedFeatures.set(definition.id, definition.features ?? []);
    }
  }
  const instances = evaluation.instances.map((entry) => ({
    instanceId: entry.instance.id,
    name: entry.instance.name,
    definitionId: entry.instance.definitionId,
    features: resolvedFeatures.get(entry.instance.definitionId) ?? [],
    matrix: entry.matrix,
    phantom: entry.instance.phantom ?? false,
    sheetMetalRule: prepared.sheetMetalRule,
  }));
  const rootHasSolid = prepared.features.some((feature) => feature.kind !== 'sketch');
  if (rootHasSolid) {
    instances.unshift({
      instanceId: '__root__',
      name: 'Root body',
      definitionId: '__root__',
      features: prepared.features,
      matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      phantom: false,
      sheetMetalRule: prepared.sheetMetalRule,
    });
  }
  return { prepared, evaluation, instances };
}

const hasAssembly = (document: CadDesign) => (document.components?.length ?? 0) > 0;

export const cadRouter = t.router({
  kernelStatus: protectedProcedure.query(async () => {
    if (!cadKernelInstalled()) return { installed: false, kernel: null };
    try {
      const health = await callCadKernel<{ kernel: string }>({ op: 'health' });
      return { installed: true, kernel: health.kernel };
    } catch {
      return { installed: false, kernel: null };
    }
  }),
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select({
        id: cadDesigns.id,
        name: cadDesigns.name,
        updatedAt: cadDesigns.updatedAt,
      })
      .from(cadDesigns)
      .where(eq(cadDesigns.userId, ctx.session.user.id))
      .orderBy(desc(cadDesigns.updatedAt));
    return rows.map((row) => ({ ...row, updatedAt: row.updatedAt.toISOString() }));
  }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(cadDesigns)
        .where(and(eq(cadDesigns.id, input.id), eq(cadDesigns.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
      return toClient(row);
    }),
  create: protectedProcedure
    .input(z.object({ name: z.string().trim().min(1).max(200), document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(cadDesigns)
        .values({ userId: ctx.session.user.id, name: input.name, document: input.document })
        .returning();
      return toClient(row);
    }),
  save: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: z.string().trim().min(1).max(200).optional(),
        document: designInput.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      if (input.baseUpdatedAt) {
        const [current] = await db
          .select({ updatedAt: cadDesigns.updatedAt })
          .from(cadDesigns)
          .where(and(eq(cadDesigns.id, input.id), eq(cadDesigns.userId, ctx.session.user.id)))
          .limit(1);
        assertWriteBaseCurrent(input.baseUpdatedAt, current?.updatedAt);
      }
      const [row] = await db
        .update(cadDesigns)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.document !== undefined ? { document: input.document } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(cadDesigns.id, input.id), eq(cadDesigns.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
      return toClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const deleted = await db
        .delete(cadDesigns)
        .where(and(eq(cadDesigns.id, input.id), eq(cadDesigns.userId, ctx.session.user.id)))
        .returning({ id: cadDesigns.id });
      if (deleted.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Design not found' });
      }
      return { deleted: true };
    }),
  solveSketch: protectedProcedure
    .input(
      z.object({
        entities: z.array(entityInput).max(10000),
        constraints: z.array(constraintInput).max(10000),
        drag: z.object({ point: pointRefInput, x: num, y: num }).optional(),
      }),
    )
    .mutation(async ({ input }) =>
      solveSketch(input.entities, input.constraints as CadConstraint[], input.drag),
    ),
  recompute: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      if (hasAssembly(document)) {
        const { instances } = await assemblyRequest(ctx.session.user.id, document);
        return kernel<CadRecomputeResult>({ op: 'assembly', instances });
      }
      return kernel<CadRecomputeResult>({
        op: 'recompute',
        design: prepareDesign(document),
      });
    }),
  exportStep: protectedProcedure
    .input(z.object({ document: designInput }))
    .mutation(async ({ ctx, input }) => {
      const document = input.document as CadDesign;
      if (hasAssembly(document)) {
        const { instances } = await assemblyRequest(ctx.session.user.id, document);
        return kernel<{ dataBase64: string; mass: CadMassProperties }>({
          op: 'exportAssemblyStep',
          instances,
        });
      }
      return kernel<{ dataBase64: string; mass: CadMassProperties }>({
        op: 'exportStep',
        design: prepareDesign(document),
      });
    }),
  /** Assembly analysis: transforms, joint states, diagnostics, BOM,
   * interference volumes, clearances, exploded-view transforms. */
  assemblyAnalysis: protectedProcedure
    .input(
      z.object({
        document: designInput,
        explodeFactor: num.min(0).max(10).optional(),
        clearanceThreshold: num.min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { evaluation, instances } = await assemblyRequest(
        ctx.session.user.id,
        input.document as CadDesign,
      );
      const result = await kernel<CadRecomputeResult>({
        op: 'assembly',
        instances,
        massOnly: true,
      });
      const threshold = input.clearanceThreshold ?? 1;
      return {
        instances: evaluation.instances.map((entry) => ({
          instanceId: entry.instance.id,
          name: entry.instance.name,
          definitionId: entry.instance.definitionId,
          depth: entry.depth,
          path: entry.path,
          grounded: entry.instance.grounded ?? false,
          phantom: entry.instance.phantom ?? false,
          matrix: entry.matrix,
        })),
        joints: evaluation.joints.map((state) => ({
          jointId: state.joint.id,
          name: state.joint.name,
          type: state.joint.type,
          values: state.values,
          clamped: state.clamped,
        })),
        diagnostics: evaluation.diagnostics,
        bom: evaluation.bom,
        mass: result.mass,
        assembly: result.assembly,
        clearanceWarnings: (result.assembly?.clearances ?? []).filter(
          (entry) => entry.distance < threshold,
        ),
        exploded: explodeAssembly(evaluation, input.explodeFactor ?? 0.5),
      };
    }),
  importStep: protectedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(200),
        dataBase64: z.string().max(MAX_STEP_BASE64),
      }),
    )
    .mutation(async ({ input }) => {
      const result = await kernel<CadRecomputeResult & { stepBase64: string }>({
        op: 'importStep',
        dataBase64: input.dataBase64,
      });
      return { name: input.name, ...result };
    }),
  sheetMetalRules: protectedProcedure.query(async () => SHEET_METAL_RULE_LIBRARY),
  sheetMetalFlatPattern: protectedProcedure
    .input(
      z.object({
        document: designInput,
        stockWidth: num.positive().optional(),
        stockHeight: num.positive().optional(),
        nestGap: num.min(0).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      try {
        const pattern = sheetMetalFlatPattern(prepareDesign(input.document as CadDesign));
        return {
          ...pattern,
          nesting:
            input.stockWidth && input.stockHeight
              ? nestFlatPattern(pattern, input.stockWidth, input.stockHeight, input.nestGap ?? 5)
              : null,
        };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'flat pattern failed',
        });
      }
    }),
});
