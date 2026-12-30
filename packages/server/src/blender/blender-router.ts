import { randomUUID } from 'node:crypto';
import { blenderScenes } from '@dockflow/client/db/schema';
import { applyCurveOperator } from '@dockflow/client/lib/blender/apply-curve-operator';
import { applyMeshOperator } from '@dockflow/client/lib/blender/apply-mesh-operator';
import { curveStatistics } from '@dockflow/client/lib/blender/curve-statistics';
import { defaultCamera } from '@dockflow/client/lib/blender/default-camera';
import { defaultConstraint } from '@dockflow/client/lib/blender/default-constraint';
import { defaultCurve } from '@dockflow/client/lib/blender/default-curve';
import { defaultEmpty } from '@dockflow/client/lib/blender/default-empty';
import { defaultLattice } from '@dockflow/client/lib/blender/default-lattice';
import { defaultLight } from '@dockflow/client/lib/blender/default-light';
import { defaultMetaball } from '@dockflow/client/lib/blender/default-metaball';
import { defaultModifier } from '@dockflow/client/lib/blender/default-modifier';
import { defaultPointCloud } from '@dockflow/client/lib/blender/default-point-cloud';
import { defaultSpeaker } from '@dockflow/client/lib/blender/default-speaker';
import { defaultSurface } from '@dockflow/client/lib/blender/default-surface';
import { defaultText } from '@dockflow/client/lib/blender/default-text';
import { defaultVolume } from '@dockflow/client/lib/blender/default-volume';
import type { CurveOperator } from '@dockflow/client/lib/blender/evaluate-curve';
import { evaluateModifiers } from '@dockflow/client/lib/blender/evaluate-modifiers';
import { evaluateTransform } from '@dockflow/client/lib/blender/evaluate-transform';
import { exportGltf } from '@dockflow/client/lib/blender/export-gltf';
import { importGltfObjects } from '@dockflow/client/lib/blender/import-gltf-objects';
import type { MeshOperator } from '@dockflow/client/lib/blender/mesh-operators';
import { meshStatistics } from '@dockflow/client/lib/blender/mesh-statistics';
import { primitiveMesh } from '@dockflow/client/lib/blender/primitive-mesh';
import {
  type BlenderConstraint,
  type BlenderModifier,
  type BlenderObject,
  type BlenderSceneDocument,
  defaultSceneDocument,
  identityTransform,
} from '@dockflow/client/lib/blender/scene-types';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { assertWriteBaseCurrent } from '../assert-write-base-current';
import { animationProcedures } from '../blender-animation';
import { armatureProcedures } from '../blender-armature';
import { bakingProcedures } from '../blender-baking';
import { curveInput, curveOperatorInput } from '../blender-curve-input';
import { geometryNodeProcedures } from '../blender-geometry-nodes';
import { greasePencilProcedures } from '../blender-grease-pencil';
import { imageProcedures } from '../blender-images';
import { inputProcedures } from '../blender-input';
import { blenderKeysetPage } from '../blender-keyset-page';
import { latticeProcedures } from '../blender-lattice';
import { materialProcedures } from '../blender-materials';
import { meshOperatorInput } from '../blender-mesh-operator-input';
import { metaballProcedures } from '../blender-metaball';
import { metaballElementTypeInput } from '../blender-metaball-input';
import { nodeGroupProcedures } from '../blender-node-groups';
import { paintProcedures } from '../blender-paint';
import { particleProcedures } from '../blender-particles';
import { performanceProcedures } from '../blender-performance';
import { physicsProcedures } from '../blender-physics';
import { renderProcedures } from '../blender-rendering';
import { sceneObjectProcedures } from '../blender-scene-objects';
import { emptyDisplayTypeInput, lightTypeInput } from '../blender-scene-objects-input';
import { scriptingProcedures } from '../blender-scripting';
import { sculptProcedures } from '../blender-sculpt';
import { sequencerProcedures } from '../blender-sequencer';
import { shaderNodeProcedures } from '../blender-shader-nodes';
import { surfaceProcedures } from '../blender-surface';
import { surfacePresetInput } from '../blender-surface-input';
import { textProcedures } from '../blender-text';
import { trackingProcedures } from '../blender-tracking';
import { uvProcedures } from '../blender-uv';
import { volumeProcedures } from '../blender-volume';
import { pointCloudPresetInput, volumePresetInput } from '../blender-volume-input';
import { workspacesProcedures } from '../blender-workspaces';
import { worldProcedures } from '../blender-worlds';
import { loadObject } from '../load-object';
import { loadScene } from '../load-scene';
import { protectedProcedure, t } from '../procedure';
import { refreshAllTextMeshes } from '../refresh-all-text-meshes';
import { refreshTextMesh } from '../refresh-text-mesh';
import { requireDb } from '../require-db';
import { saveDocument } from '../save-document';
import { syncNodeIdentity } from '../sync-node-identity';
import { toClient } from '../to-client';
import { trashNodeIdentity } from '../trash-node-identity';
import { trashedNodeSourceIds } from '../trashed-node-source-ids';
import { uniqueName } from '../unique-name';
import {
  baseMeshOf,
  constraintInput,
  documentInput,
  MAX_IMPORT_BYTES,
  modifierInput,
  transformInput,
} from './scene-input';

export const blenderRouter = t.router({
  list: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(100).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (updated_at, id) desc (database.md
      // §22): no OFFSET, so concurrent saves cannot shift a page.
      // Rows carry their full scene JSON, so the page cap is 100.
      const limit = input?.limit ?? 50;
      const cursor = input?.cursor ? decodeKeysetCursor(input.cursor) : null;
      const cursorId = cursor ? Number(cursor.id) : null;
      if (cursor && (!Number.isInteger(cursorId) || (cursorId as number) < 1)) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
      }
      const db = requireDb();
      const rows = await db
        .select()
        .from(blenderScenes)
        .where(
          and(
            eq(blenderScenes.userId, ctx.session.user.id),
            cursor
              ? or(
                  lt(blenderScenes.updatedAt, new Date(cursor.createdAt)),
                  and(
                    eq(blenderScenes.updatedAt, new Date(cursor.createdAt)),
                    lt(blenderScenes.id, cursorId as number),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(blenderScenes.updatedAt), desc(blenderScenes.id))
        .limit(limit + 1);
      const trashed = await trashedNodeSourceIds(db, {
        ownerId: ctx.session.user.id,
        kind: 'blender',
        sourceIds: rows.map((row) => row.id),
      });
      const page = blenderKeysetPage(rows, limit, trashed);
      return {
        items: page.items.map((row) => ({
          id: row.id,
          name: row.name,
          objectCount: (row.document as BlenderSceneDocument).objects.length,
          updatedAt: row.updatedAt.toISOString(),
        })),
        nextCursor: page.nextCursor,
      };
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
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'blender',
        sourceId: row!.id,
        name: row!.name,
      });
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
      await refreshAllTextMeshes(input.document as BlenderSceneDocument);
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
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'blender',
        sourceId: row!.id,
        name: row!.name,
      });
      return toClient(row as typeof blenderScenes.$inferSelect);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select({ id: blenderScenes.id, name: blenderScenes.name })
        .from(blenderScenes)
        .where(and(eq(blenderScenes.id, input.id), eq(blenderScenes.userId, ctx.session.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Scene not found' });
      // Delete = trash (database.md §11); purge hard-deletes.
      await trashNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'blender',
        sourceId: row.id,
        name: row.name,
      });
      return { deleted: true, trashed: true };
    }),
  addObject: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        kind: z.enum([
          'primitive',
          'curve',
          'surface',
          'metaball',
          'text',
          'lattice',
          'camera',
          'light',
          'empty',
          'speaker',
          'volume',
          'pointCloud',
        ]),
        metaballPreset: metaballElementTypeInput.optional(),
        curvePreset: z.enum(['bezier', 'circle', 'nurbs', 'poly']).optional(),
        surfacePreset: surfacePresetInput.optional(),
        lightPreset: lightTypeInput.optional(),
        emptyPreset: emptyDisplayTypeInput.optional(),
        volumePreset: volumePresetInput.optional(),
        pointCloudPreset: pointCloudPresetInput.optional(),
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
          : input.kind === 'curve'
            ? (input.curvePreset ?? 'bezier').replace(/^./, (c) => c.toUpperCase())
            : input.kind === 'surface'
              ? `Surface ${(input.surfacePreset ?? 'patch').replace(/^./, (c) => c.toUpperCase())}`
              : input.kind === 'metaball'
                ? 'Mball'
                : input.kind === 'text'
                  ? 'Text'
                  : input.kind === 'lattice'
                    ? 'Lattice'
                    : input.kind === 'light'
                      ? `${(input.lightPreset ?? 'point').replace(/^./, (c) => c.toUpperCase())} Light`
                      : input.kind === 'empty'
                        ? 'Empty'
                        : input.kind === 'volume'
                          ? 'Volume'
                          : input.kind === 'pointCloud'
                            ? 'Point Cloud'
                            : input.kind.replace(/^./, (c) => c.toUpperCase()));
      const object: BlenderObject = {
        id: randomUUID(),
        name: uniqueName(document, baseName),
        kind: input.kind,
        ...(input.kind === 'primitive' ? { primitive: input.primitive ?? 'cube' } : {}),
        ...(input.kind === 'curve' ? { curve: defaultCurve(input.curvePreset ?? 'bezier') } : {}),
        ...(input.kind === 'surface'
          ? { surface: defaultSurface(input.surfacePreset ?? 'patch') }
          : {}),
        ...(input.kind === 'metaball'
          ? { metaball: defaultMetaball(input.metaballPreset ?? 'ball') }
          : {}),
        ...(input.kind === 'text' ? { text: defaultText() } : {}),
        ...(input.kind === 'lattice' ? { lattice: defaultLattice() } : {}),
        ...(input.kind === 'empty' ? { empty: defaultEmpty(input.emptyPreset) } : {}),
        ...(input.kind === 'light' ? { light: defaultLight(input.lightPreset) } : {}),
        ...(input.kind === 'camera' ? { camera: defaultCamera() } : {}),
        ...(input.kind === 'speaker' ? { speaker: defaultSpeaker() } : {}),
        ...(input.kind === 'volume' ? { volume: defaultVolume(input.volumePreset) } : {}),
        ...(input.kind === 'pointCloud'
          ? { pointCloud: defaultPointCloud(input.pointCloudPreset) }
          : {}),
        transform: input.transform ?? identityTransform(),
        color: input.color ?? '#8a8f98',
        visible: true,
      };
      document.objects.push(object);
      await refreshTextMesh(document, object);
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
        operator: meshOperatorInput,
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
      const mesh = baseMeshOf(object, document);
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
          'lattice',
          'triangulate',
          'smooth',
          'geometryNodes',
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
      const base = baseMeshOf(object, document);
      if (!base) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object has no mesh' });
      const stack = object.modifiers ?? [];
      const upto = input.modifierId
        ? stack.findIndex((m) => m.id === input.modifierId)
        : stack.length - 1;
      if (upto < 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Modifier not found' });
      object.mesh = evaluateModifiers(base, stack.slice(0, upto + 1), {
        object,
        objects: document.objects,
        document,
      });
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
  updateCurve: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        curve: curveInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      if (object.kind !== 'curve') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object is not a curve' });
      }
      object.curve = input.curve;
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: curveStatistics(object.curve) };
    }),
  curveOperator: protectedProcedure
    .input(
      z.object({
        sceneId: z.number().int(),
        objectId: z.string().min(1).max(100),
        operator: curveOperatorInput,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      if (object.kind !== 'curve' || !object.curve) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object is not a curve' });
      }
      try {
        object.curve = applyCurveOperator(object.curve, input.operator as CurveOperator);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Curve operator failed',
        });
      }
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: curveStatistics(object.curve) };
    }),
  curveStatistics: protectedProcedure
    .input(z.object({ sceneId: z.number().int(), objectId: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const { object } = await loadObject(ctx.session.user.id, input.sceneId, input.objectId);
      if (object.kind !== 'curve' || !object.curve) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Object is not a curve' });
      }
      return curveStatistics(object.curve);
    }),
  convertToMesh: protectedProcedure
    .input(z.object({ sceneId: z.number().int(), objectId: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const mesh = baseMeshOf(object, document);
      if (!mesh) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'No evaluated mesh to convert (set bevel/extrude depth, or convert the metaball family basis)',
        });
      }
      object.kind = 'mesh';
      object.mesh = mesh;
      delete object.curve;
      delete object.surface;
      delete object.metaball;
      delete object.text;
      delete object.lattice;
      delete object.volume;
      delete object.pointCloud;
      delete object.primitive;
      const saved = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { object, scene: saved, statistics: meshStatistics(mesh) };
    }),
  evaluatedObject: protectedProcedure
    .input(z.object({ sceneId: z.number().int(), objectId: z.string().min(1).max(100) }))
    .query(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      const base = baseMeshOf(object, document);
      const mesh = base
        ? evaluateModifiers(base, object.modifiers ?? [], {
            object,
            objects: document.objects,
            document,
          })
        : null;
      return {
        objectId: object.id,
        transform: evaluateTransform(object, document.objects),
        mesh,
        statistics: mesh ? meshStatistics(mesh) : null,
      };
    }),
  ...surfaceProcedures,
  ...latticeProcedures,
  ...sceneObjectProcedures,
  ...metaballProcedures,
  ...textProcedures,
  ...volumeProcedures,
  ...sculptProcedures,
  ...paintProcedures,
  ...uvProcedures,
  ...materialProcedures,
  ...shaderNodeProcedures,
  ...nodeGroupProcedures,
  ...imageProcedures,
  ...bakingProcedures,
  ...worldProcedures,
  ...geometryNodeProcedures,
  ...particleProcedures,
  ...physicsProcedures,
  ...armatureProcedures,
  ...animationProcedures,
  ...greasePencilProcedures,
  ...renderProcedures,
  ...sequencerProcedures,
  ...trackingProcedures,
  ...scriptingProcedures,
  ...workspacesProcedures,
  ...inputProcedures,
  ...performanceProcedures,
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
