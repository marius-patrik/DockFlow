import { randomUUID } from 'node:crypto';
import { applySlotOperator } from '@dockflow/client/lib/blender/apply-slot-operator';
import { assignFacesToSlot } from '@dockflow/client/lib/blender/assign-faces-to-slot';
import { defaultMaterial } from '@dockflow/client/lib/blender/default-material';
import { materialLibrary } from '@dockflow/client/lib/blender/material-library';
import { materialPreviewSvg } from '@dockflow/client/lib/blender/material-preview-svg';
import { materialStatistics } from '@dockflow/client/lib/blender/material-statistics';
import { normalizeMaterial } from '@dockflow/client/lib/blender/normalize-material';
import { normalizeMaterials } from '@dockflow/client/lib/blender/normalize-materials';
import { normalizePrincipled } from '@dockflow/client/lib/blender/normalize-principled';
import type { BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';
import { selectFacesBySlot } from '@dockflow/client/lib/blender/select-faces-by-slot';
import { uniqueMaterialName } from '@dockflow/client/lib/blender/unique-material-name';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  materialInput,
  materialOperatorInput,
  materialSlotOperatorInput,
  principledInput,
} from './blender-materials-input';
import { objectRef } from './blender-sculpt';
import { editableMesh } from './editable-mesh';
import { loadObject } from './load-object';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Material procedures (slice 21), spread into the blender router
 * so they auto-project as MCP tools. Data-blocks, slots and face
 * assignment mutate server-side on the scene document. */

const sceneRef = z.object({ sceneId: z.number().int() });

async function mutateDocument(
  userId: string,
  sceneId: number,
  apply: (document: BlenderSceneDocument) => Record<string, unknown> = () => ({}),
) {
  const row = await loadScene(userId, sceneId);
  const document = row.document as BlenderSceneDocument;
  normalizeMaterials(document);
  let extra: Record<string, unknown>;
  try {
    extra = apply(document);
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'Material operator failed',
    });
  }
  normalizeMaterials(document);
  const scene = await saveDocument(userId, sceneId, document);
  return {
    scene,
    materials: document.materials ?? [],
    statistics: materialStatistics(document),
    ...extra,
  };
}

function findMaterial(document: BlenderSceneDocument, materialId: string) {
  const material = (document.materials ?? []).find((m) => m.id === materialId);
  if (!material) throw new TRPCError({ code: 'NOT_FOUND', message: 'Material not found' });
  return material;
}

export const materialProcedures = {
  materials: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const row = await loadScene(ctx.session.user.id, input.sceneId);
    const document = row.document as BlenderSceneDocument;
    return {
      materials: normalizeMaterials(document),
      library: materialLibrary(),
      statistics: materialStatistics(document),
    };
  }),
  materialCreate: protectedProcedure
    .input(
      sceneRef.extend({
        name: z.string().trim().min(1).max(200).optional(),
        libraryName: z.string().trim().min(1).max(200).optional(),
        objectId: z.string().max(100).optional(),
        slotIndex: z.number().int().min(0).max(255).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateDocument(ctx.session.user.id, input.sceneId, (document) => {
        const materials = document.materials ?? [];
        const entry = input.libraryName
          ? materialLibrary().find((e) => e.name === input.libraryName)
          : undefined;
        if (input.libraryName && !entry) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Library material not found' });
        }
        const material = defaultMaterial(
          `material:${randomUUID()}`,
          uniqueMaterialName(materials, input.name ?? entry?.name ?? 'Material'),
          entry
            ? {
                principled: normalizePrincipled({
                  ...defaultMaterial('x', 'x').principled,
                  ...entry.principled,
                }),
                ...(entry.blendMode ? { blendMode: entry.blendMode } : {}),
                ...(entry.preview ? { preview: entry.preview } : {}),
              }
            : {},
        );
        materials.push(material);
        document.materials = materials;
        if (input.objectId) {
          const object = document.objects.find((o) => o.id === input.objectId);
          if (!object) throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
          const slots = object.materialSlots ?? [];
          if (input.slotIndex !== undefined && slots[input.slotIndex]) {
            (slots[input.slotIndex] as { materialId: string | null }).materialId = material.id;
            object.activeMaterialSlot = input.slotIndex;
          } else {
            slots.push({ materialId: material.id, link: 'data' });
            object.activeMaterialSlot = slots.length - 1;
          }
          object.materialSlots = slots;
        }
        return { material };
      }),
    ),
  materialUpdate: protectedProcedure
    .input(
      sceneRef.extend({
        materialId: z.string().min(1).max(100),
        material: materialInput.partial().omit({ id: true }).optional(),
        principled: principledInput.partial().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateDocument(ctx.session.user.id, input.sceneId, (document) => {
        const material = findMaterial(document, input.materialId);
        const merged = normalizeMaterial({
          ...material,
          ...input.material,
          id: material.id,
          principled: {
            ...material.principled,
            ...input.material?.principled,
            ...input.principled,
          },
        });
        if (input.material?.name && input.material.name !== material.name) {
          merged.name = uniqueMaterialName(
            (document.materials ?? []).filter((m) => m.id !== material.id),
            input.material.name,
          );
        }
        Object.assign(material, merged);
        return { material };
      }),
    ),
  materialOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: materialOperatorInput,
        materialId: z.string().max(100).optional(),
        objectId: z.string().max(100).optional(),
        slotIndex: z.number().int().min(0).max(255).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateDocument(ctx.session.user.id, input.sceneId, (document) => {
        const materials = document.materials ?? [];
        if (input.operator === 'purgeUnused') {
          const stats = materialStatistics(document);
          const keep = new Set(
            stats.materials.filter((m) => m.users > 0 || m.fakeUser).map((m) => m.id),
          );
          const purged = materials.filter((m) => !keep.has(m.id)).map((m) => m.name);
          document.materials = materials.filter((m) => keep.has(m.id));
          return { purged };
        }
        if (!input.materialId) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'materialId is required' });
        }
        const material = findMaterial(document, input.materialId);
        switch (input.operator) {
          case 'duplicate': {
            const copy = normalizeMaterial({
              ...structuredClone(material),
              id: `material:${randomUUID()}`,
              name: uniqueMaterialName(materials, material.name),
            });
            materials.push(copy);
            return { material: copy };
          }
          case 'delete': {
            document.materials = materials.filter((m) => m.id !== material.id);
            for (const object of document.objects) {
              for (const slot of object.materialSlots ?? []) {
                if (slot.materialId === material.id) slot.materialId = null;
              }
            }
            return { deleted: material.name };
          }
          case 'toggleFakeUser': {
            material.fakeUser = !material.fakeUser;
            return { material };
          }
          case 'makeSingleUser': {
            const object = document.objects.find((o) => o.id === input.objectId);
            const slotIndex = input.slotIndex ?? object?.activeMaterialSlot ?? 0;
            const slot = object?.materialSlots?.[slotIndex];
            if (!object || !slot || slot.materialId !== material.id) {
              throw new TRPCError({
                code: 'BAD_REQUEST',
                message: 'Slot does not use this material',
              });
            }
            const copy = normalizeMaterial({
              ...structuredClone(material),
              id: `material:${randomUUID()}`,
              name: uniqueMaterialName(materials, material.name),
            });
            materials.push(copy);
            slot.materialId = copy.id;
            return { material: copy };
          }
        }
        return {};
      }),
    ),
  materialSlot: protectedProcedure
    .input(
      objectRef.extend({
        operator: materialSlotOperatorInput,
        slotIndex: z.number().int().min(0).max(255).optional(),
        materialId: z.string().max(100).nullable().optional(),
        sourceObjectId: z.string().max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateDocument(ctx.session.user.id, input.sceneId, (document) => {
        const object = document.objects.find((o) => o.id === input.objectId);
        if (!object) throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
        const slots = applySlotOperator(document, object, input.operator, input);
        return { object, slots };
      }),
    ),
  materialAssignFaces: protectedProcedure
    .input(
      objectRef.extend({
        slotIndex: z.number().int().min(0).max(255),
        faces: z.array(z.number().int().min(0)).max(200000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateDocument(ctx.session.user.id, input.sceneId, (document) => {
        const object = document.objects.find((o) => o.id === input.objectId);
        if (!object) throw new TRPCError({ code: 'NOT_FOUND', message: 'Object not found' });
        editableMesh(object);
        const assigned = assignFacesToSlot(object, input.slotIndex, input.faces);
        return { object, assigned };
      }),
    ),
  materialSelectFaces: protectedProcedure
    .input(objectRef.extend({ slotIndex: z.number().int().min(0).max(255) }))
    .query(async ({ ctx, input }) => {
      const { document, object } = await loadObject(
        ctx.session.user.id,
        input.sceneId,
        input.objectId,
      );
      normalizeMaterials(document);
      const faces = selectFacesBySlot(object, input.slotIndex);
      return { faces, count: faces.length };
    }),
  materialPreview: protectedProcedure
    .input(
      sceneRef.extend({
        materialId: z.string().min(1).max(100),
        size: z.number().int().min(32).max(1024).default(160),
      }),
    )
    .query(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      normalizeMaterials(document);
      const material = findMaterial(document, input.materialId);
      return { svg: materialPreviewSvg(material, input.size), material };
    }),
  materialStatistics: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const row = await loadScene(ctx.session.user.id, input.sceneId);
    return materialStatistics(row.document as BlenderSceneDocument);
  }),
};
