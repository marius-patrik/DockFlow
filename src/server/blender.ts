import { randomUUID } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { blenderScenes } from '../db/schema';
import { defaultConstraint, evaluateTransform } from '../lib/blender/evaluate-constraints';
import { defaultModifier, evaluateModifiers } from '../lib/blender/evaluate-modifiers';
import { exportGltf } from '../lib/blender/export-gltf';
import { importGltfObjects } from '../lib/blender/import-gltf';
import {
  applyMeshOperator,
  type MeshOperator,
  meshStatistics,
} from '../lib/blender/mesh-operators';
import { primitiveMesh } from '../lib/blender/primitive-mesh';
import {
  type BlenderConstraint,
  type BlenderModifier,
  type BlenderObject,
  type BlenderSceneDocument,
  defaultSceneDocument,
  identityTransform,
} from '../lib/blender/scene-types';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { protectedProcedure, requireDb, t } from './procedure';

/** Blender editor scenes + operators (docs/plans/blender-editor.md).
 * Operators are the only mutation path and run server-side; every
 * procedure here is auto-exposed as an MCP tool (dockflow_blender_*),
 * so agents get exactly the human's control. */

const MAX_DOCUMENT_BYTES = 16 * 1024 * 1024;
const MAX_IMPORT_BYTES = 8 * 1024 * 1024;

const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const transformInput = z.object({ position: vec3, rotation: vec3, scale: vec3 });
const meshInput = z.object({
  vertices: z.array(vec3).max(200000),
  faces: z.array(z.array(z.number().int().min(0)).min(3).max(1000)).max(200000),
  shadeSmooth: z.boolean().optional(),
});

const axesInput = z.tuple([z.boolean(), z.boolean(), z.boolean()]);
const modifierBase = {
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  showViewport: z.boolean(),
  showRender: z.boolean(),
};
const modifierInput = z.discriminatedUnion('type', [
  z.object({
    ...modifierBase,
    type: z.literal('array'),
    count: z.number().int().min(1).max(1000),
    offset: vec3,
  }),
  z.object({
    ...modifierBase,
    type: z.literal('mirror'),
    axes: axesInput,
    mergeDistance: z.number().finite().min(0).max(10),
  }),
  z.object({
    ...modifierBase,
    type: z.literal('subdivision'),
    levels: z.number().int().min(0).max(4),
    subdivisionType: z.enum(['catmullClark', 'simple']),
  }),
  z.object({
    ...modifierBase,
    type: z.literal('solidify'),
    thickness: z.number().finite().min(-10).max(10),
    offset: z.number().finite().min(-1).max(1),
  }),
  z.object({
    ...modifierBase,
    type: z.literal('simpleDeform'),
    mode: z.enum(['twist', 'bend', 'taper', 'stretch']),
    axis: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    angle: z.number().finite(),
    factor: z.number().finite(),
  }),
  z.object({ ...modifierBase, type: z.literal('triangulate') }),
  z.object({
    ...modifierBase,
    type: z.literal('smooth'),
    factor: z.number().finite().min(0).max(1),
    iterations: z.number().int().min(1).max(100),
  }),
]);
const constraintInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  type: z.enum([
    'copyLocation',
    'copyRotation',
    'copyScale',
    'copyTransforms',
    'limitLocation',
    'limitRotation',
    'limitScale',
    'dampedTrack',
  ]),
  enabled: z.boolean(),
  influence: z.number().finite().min(0).max(1),
  axes: axesInput,
  targetId: z.string().max(100).nullable(),
  min: vec3.optional(),
  max: vec3.optional(),
});
const objectInput = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1).max(200),
  kind: z.enum(['primitive', 'mesh', 'camera', 'light', 'empty']),
  primitive: z.enum(['cube', 'sphere', 'cylinder', 'cone', 'plane', 'torus']).optional(),
  mesh: meshInput.optional(),
  assetId: z.string().max(100).optional(),
  parentId: z.string().max(100).nullable().optional(),
  transform: transformInput,
  modifiers: z.array(modifierInput).max(100).optional(),
  constraints: z.array(constraintInput).max(100).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  visible: z.boolean(),
});
const documentInput = z
  .object({
    schemaVersion: z.literal(1),
    objects: z.array(objectInput).max(10000),
    assets: z.record(
      z.string(),
      z.object({
        id: z.string().max(100),
        name: z.string().max(300),
        mime: z.string().max(100),
        dataBase64: z.string().max(MAX_IMPORT_BYTES * 2),
      }),
    ),
  })
  .refine((doc) => Buffer.byteLength(JSON.stringify(doc), 'utf8') <= MAX_DOCUMENT_BYTES, {
    message: 'Scene document exceeds 16 MB',
  });

function toClient(row: typeof blenderScenes.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    document: row.document as BlenderSceneDocument,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadScene(userId: string, id: number) {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(blenderScenes)
    .where(and(eq(blenderScenes.id, id), eq(blenderScenes.userId, userId)))
    .limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Scene not found' });
  return row;
}

async function saveDocument(userId: string, id: number, document: BlenderSceneDocument) {
  const db = requireDb();
  const [row] = await db
    .update(blenderScenes)
    .set({ document, updatedAt: new Date() })
    .where(and(eq(blenderScenes.id, id), eq(blenderScenes.userId, userId)))
    .returning();
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Scene not found' });
  return toClient(row);
}

function uniqueName(document: BlenderSceneDocument, base: string): string {
  const names = new Set(document.objects.map((o) => o.name));
  if (!names.has(base)) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base}.${String(i).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
  }
}

async function loadObject(userId: string, sceneId: number, objectId: string) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  const object = document.objects.find((o) => o.id === objectId);
  if (!object) throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
  return { document, object };
}
function baseMeshOf(object: BlenderObject) {
  if (object.mesh) return object.mesh;
  if (object.kind === 'primitive' && object.primitive) return primitiveMesh(object.primitive);
  return null;
}

export const blenderRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(blenderScenes)
      .where(eq(blenderScenes.userId, ctx.session.user.id))
      .orderBy(desc(blenderScenes.updatedAt));
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      objectCount: (row.document as BlenderSceneDocument).objects.length,
      updatedAt: row.updatedAt.toISOString(),
    }));
  }),
  get: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => toClient(await loadScene(ctx.session.user.id, input.id))),
  create: protectedProcedure
    .input(z.object({ name: z.string().trim().min(1).max(200).optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(blenderScenes)
        .values({
          userId: ctx.session.user.id,
          name: input.name ?? 'Scene',
          document: defaultSceneDocument(),
        })
        .returning();
      return toClient(row as typeof blenderScenes.$inferSelect);
    }),
  save: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: z.string().trim().min(1).max(200).optional(),
        document: documentInput,
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const current = await loadScene(ctx.session.user.id, input.id);
      if (input.baseUpdatedAt) assertWriteBaseCurrent(input.baseUpdatedAt, current.updatedAt);
      const db = requireDb();
      const [row] = await db
        .update(blenderScenes)
        .set({
          document: input.document,
          ...(input.name ? { name: input.name } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(blenderScenes.id, input.id), eq(blenderScenes.userId, ctx.session.user.id)))
        .returning();
      return toClient(row as typeof blenderScenes.$inferSelect);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const deleted = await db
        .delete(blenderScenes)
        .where(and(eq(blenderScenes.id, input.id), eq(blenderScenes.userId, ctx.session.user.id)))
        .returning({ id: blenderScenes.id });
      if (deleted.length === 0)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Scene not found' });
      return { deleted: true };
    }),
  addObject: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        kind: z.enum(['primitive', 'camera', 'light', 'empty']),
        primitive: z.enum(['cube', 'sphere', 'cylinder', 'cone', 'plane', 'torus']).optional(),
        name: z.string().trim().min(1).max(200).optional(),
        transform: transformInput.optional(),
        color: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      const baseName =
        input.name ??
        (input.kind === 'primitive'
          ? (input.primitive ?? 'cube').replace(/^./, (c) => c.toUpperCase())
          : input.kind.replace(/^./, (c) => c.toUpperCase()));
      const object: BlenderObject = {
        id: randomUUID(),
        name: uniqueName(document, baseName),
        kind: input.kind,
        ...(input.kind === 'primitive' ? { primitive: input.primitive ?? 'cube' } : {}),
        transform: input.transform ?? identityTransform(),
        color: input.color ?? '#8a8f98',
        visible: true,
      };
      document.objects.push(object);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved };
    }),
  updateObject: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        name: z.string().trim().min(1).max(200).optional(),
        transform: transformInput.optional(),
        color: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .optional(),
        visible: z.boolean().optional(),
        parentId: z.string().max(100).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      const object = document.objects.find((o) => o.id === input.objectId);
      if (!object) throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
      if (input.name !== undefined) object.name = input.name;
      if (input.transform !== undefined) object.transform = input.transform;
      if (input.color !== undefined) object.color = input.color;
      if (input.visible !== undefined) object.visible = input.visible;
      if (input.parentId !== undefined) object.parentId = input.parentId;
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved };
    }),
  duplicateObject: protectedProcedure
    .input(z.object({ sceneId: z.number().int(), objectId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      const source = document.objects.find((o) => o.id === input.objectId);
      if (!source) throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
      const copy: BlenderObject = {
        ...structuredClone(source),
        id: randomUUID(),
        name: uniqueName(document, source.name),
      };
      document.objects.push(copy);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object: copy, scene: saved };
    }),
  deleteObject: protectedProcedure
    .input(z.object({ sceneId: z.number().int(), objectId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      const before = document.objects.length;
      document.objects = document.objects.filter((o) => o.id !== input.objectId);
      if (document.objects.length === before) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
      }
      for (const object of document.objects) {
        if (object.parentId === input.objectId) object.parentId = null;
      }
      return saveDocument(ctx.session.user.id, input.sceneId, document);
    }),
  importGltf: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        fileName: z.string().trim().min(1).max(300),
        dataBase64: z.string().max(MAX_IMPORT_BYTES * 2),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const bytes = Buffer.from(input.dataBase64, 'base64');
      if (bytes.length > MAX_IMPORT_BYTES) {
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'glTF file exceeds 8 MB' });
      }
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      const assetId = randomUUID();
      let objects: BlenderObject[];
      try {
        objects = importGltfObjects(bytes, assetId, () => randomUUID());
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Invalid glTF file',
        });
      }
      for (const object of objects) object.name = uniqueName(document, object.name);
      document.assets[assetId] = {
        id: assetId,
        name: input.fileName,
        mime: input.fileName.toLowerCase().endsWith('.glb')
          ? 'model/gltf-binary'
          : 'model/gltf+json',
        dataBase64: input.dataBase64,
      };
      document.objects.push(...objects);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { objects, scene: saved };
    }),
  meshOperator: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        operator: z.discriminatedUnion('type', [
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
            axis: z.union([z.literal(0), z.literal(1), z.literal(2)]).nullable().optional(),
          }),
          z.object({
            type: z.literal('bisect'),
            point: vec3,
            normal: vec3,
            fill: z.boolean().optional(),
            clearInner: z.boolean().optional(),
            clearOuter: z.boolean().optional(),
          }),
        ]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      const object = document.objects.find((o) => o.id === input.objectId);
      if (!object) throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
      if (!object.mesh) {
        if (object.kind !== 'primitive' || !object.primitive) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Object has no editable mesh (convert it first)',
          });
        }
        object.mesh = primitiveMesh(object.primitive);
      }
      try {
        object.mesh = applyMeshOperator(object.mesh, input.operator as MeshOperator);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Mesh operator failed',
        });
      }
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: meshStatistics(object.mesh) };
    }),
  meshStatistics: protectedProcedure
    .input(z.object({ sceneId: z.number().int(), objectId: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      const object = document.objects.find((o) => o.id === input.objectId);
      if (!object) throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
      const mesh =
        object.mesh ??
        (object.kind === 'primitive' && object.primitive ? primitiveMesh(object.primitive) : null);
      if (!mesh) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object has no mesh' });
      return meshStatistics(mesh);
    }),

  addModifier: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        type: z.enum([
          'array',
          'mirror',
          'subdivision',
          'solidify',
          'simpleDeform',
          'triangulate',
          'smooth',
        ]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const modifier = defaultModifier(input.type, randomUUID());
      object.modifiers = [...(object.modifiers ?? []), modifier];
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, modifier, scene: saved };
    }),
  updateModifier: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        modifier: modifierInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const index = (object.modifiers ?? []).findIndex((m) => m.id === input.modifier.id);
      if (index < 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Modifier not found' });
      (object.modifiers as BlenderModifier[])[index] = input.modifier as BlenderModifier;
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved };
    }),
  removeModifier: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        modifierId: z.string().min(1).max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      object.modifiers = (object.modifiers ?? []).filter((m) => m.id !== input.modifierId);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved };
    }),
  moveModifier: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        modifierId: z.string().min(1).max(100),
        direction: z.enum(['up', 'down', 'first', 'last']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const stack = [...(object.modifiers ?? [])];
      const index = stack.findIndex((m) => m.id === input.modifierId);
      if (index < 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Modifier not found' });
      const [item] = stack.splice(index, 1);
      const target =
        input.direction === 'up'
          ? Math.max(0, index - 1)
          : input.direction === 'down'
            ? Math.min(stack.length, index + 1)
            : input.direction === 'first'
              ? 0
              : stack.length;
      stack.splice(target, 0, item as BlenderModifier);
      object.modifiers = stack;
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved };
    }),
  duplicateModifier: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        modifierId: z.string().min(1).max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const source = (object.modifiers ?? []).find((m) => m.id === input.modifierId);
      if (!source) throw new TRPCError({ code: 'NOT_FOUND', message: 'Modifier not found' });
      object.modifiers = [
        ...(object.modifiers ?? []),
        { ...structuredClone(source), id: randomUUID(), name: `${source.name} Copy` },
      ];
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved };
    }),
  applyModifier: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        modifierId: z.string().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const base = baseMeshOf(object);
      if (!base) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object has no mesh' });
      const stack = object.modifiers ?? [];
      const upto = input.modifierId
        ? stack.findIndex((m) => m.id === input.modifierId)
        : stack.length - 1;
      if (upto < 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Modifier not found' });
      object.mesh = evaluateModifiers(base, stack.slice(0, upto + 1));
      object.modifiers = stack.slice(upto + 1);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: meshStatistics(object.mesh) };
    }),
  addConstraint: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        type: constraintInput.shape.type,
        targetId: z.string().max(100).nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const constraint = defaultConstraint(input.type, randomUUID(), input.targetId ?? null);
      object.constraints = [...(object.constraints ?? []), constraint];
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, constraint, scene: saved };
    }),
  updateConstraint: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        constraint: constraintInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const index = (object.constraints ?? []).findIndex((c) => c.id === input.constraint.id);
      if (index < 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Constraint not found' });
      (object.constraints as BlenderConstraint[])[index] = input.constraint as BlenderConstraint;
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved };
    }),
  removeConstraint: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        constraintId: z.string().min(1).max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      object.constraints = (object.constraints ?? []).filter((c) => c.id !== input.constraintId);
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved };
    }),
  moveConstraint: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        constraintId: z.string().min(1).max(100),
        direction: z.enum(['up', 'down']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const stack = [...(object.constraints ?? [])];
      const index = stack.findIndex((c) => c.id === input.constraintId);
      if (index < 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Constraint not found' });
      const [item] = stack.splice(index, 1);
      stack.splice(
        input.direction === 'up' ? Math.max(0, index - 1) : Math.min(stack.length, index + 1),
        0,
        item as BlenderConstraint,
      );
      object.constraints = stack;
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved };
    }),
  evaluatedObject: protectedProcedure
    .input(z.object({ sceneId: z.number().int(), objectId: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const base = baseMeshOf(object);
      const mesh = base ? evaluateModifiers(base, object.modifiers ?? []) : null;
      return {
        objectId: object.id,
        transform: evaluateTransform(object, document.objects),
        mesh,
        statistics: mesh ? meshStatistics(mesh) : null,
      };
    }),
  exportGltf: protectedProcedure
    .input(z.object({ sceneId: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const gltf = exportGltf(row.document as BlenderSceneDocument, row.name);
      return {
        fileName: `${row.name.replace(/[^\w-]+/g, '_') || 'scene'}.gltf`,
        mime: 'model/gltf+json',
        dataBase64: Buffer.from(gltf, 'utf8').toString('base64'),
      };
    }),
});
