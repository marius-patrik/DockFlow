import { randomUUID } from 'node:crypto';
import {
  BAKE_TYPE_CATALOGUE,
  BAKE_TYPES,
  bakeImageName,
  bakeObject,
  normalizeBakeSettings,
} from '@dockflow/client/lib/blender/baking';
import { defaultImage } from '@dockflow/client/lib/blender/default-image';
import { findImage } from '@dockflow/client/lib/blender/find-image';
import { imagePixels } from '@dockflow/client/lib/blender/image-pixels';
import { MAX_IMAGE_SIZE } from '@dockflow/client/lib/blender/images';
import { normalizeMaterials } from '@dockflow/client/lib/blender/normalize-materials';
import type { BlenderSceneDocument } from '@dockflow/client/lib/blender/scene-types';
import { setImagePixels } from '@dockflow/client/lib/blender/set-image-pixels';
import { uniqueImageName } from '@dockflow/client/lib/blender/unique-image-name';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Baking procedures (slice 24), spread into the blender router
 * so they auto-project as MCP tools. Baking runs server-side and
 * writes into image data-blocks in the scene document. */

const settingsInput = z
  .object({
    type: z.enum(BAKE_TYPES).optional(),
    width: z.number().int().min(16).max(MAX_IMAGE_SIZE).optional(),
    height: z.number().int().min(16).max(MAX_IMAGE_SIZE).optional(),
    margin: z.number().int().min(0).max(64).optional(),
    clear: z.boolean().optional(),
    uvMap: z.string().max(100).optional(),
    selectedToActive: z.boolean().optional(),
    extrusion: z.number().finite().min(0).max(100).optional(),
    rayDistance: z.number().finite().min(0).max(1000).optional(),
    cageObjectId: z.string().max(100).nullable().optional(),
    udimTile: z.number().int().min(1001).max(1100).optional(),
    passes: z
      .object({
        direct: z.boolean().optional(),
        indirect: z.boolean().optional(),
        color: z.boolean().optional(),
      })
      .optional(),
    namingPattern: z.string().max(200).optional(),
  })
  .optional();

const bakeInput = z.object({
  sceneId: z.number().int(),
  objectId: z.string().min(1).max(100),
  /** Existing target image; absent = create from naming pattern. */
  imageId: z.string().max(100).optional(),
  sourceObjectIds: z.array(z.string().max(100)).max(64).optional(),
  settings: settingsInput,
});

function writeBake(
  document: BlenderSceneDocument,
  objectId: string,
  imageId: string | undefined,
  sourceObjectIds: string[] | undefined,
  rawSettings: unknown,
) {
  const settings = normalizeBakeSettings(rawSettings);
  const started = performance.now();
  let result: ReturnType<typeof bakeObject>;
  try {
    result = bakeObject(document, objectId, settings, { sourceObjectIds });
  } catch (error) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: error instanceof Error ? error.message : 'Bake failed',
    });
  }
  const object = document.objects.find((o) => o.id === objectId);
  const images = document.images ?? [];
  let image = imageId ? findImage(document, imageId) : undefined;
  if (imageId && !image) throw new TRPCError({ code: 'NOT_FOUND', message: 'Image not found' });
  if (!image) {
    const slot = object?.materialSlots?.[object.activeMaterialSlot ?? 0];
    const material = (document.materials ?? []).find((m) => m.id === slot?.materialId);
    image = defaultImage(
      `image:${randomUUID()}`,
      uniqueImageName(
        images,
        bakeImageName(settings.namingPattern, {
          object: object?.name ?? 'Object',
          material: material?.name ?? 'Material',
          type: settings.type,
          tile: settings.udimTile,
        }),
      ),
      { width: result.width, height: result.height, colorSpace: result.colorSpace },
    );
    images.push(image);
    document.images = images;
  }
  // Composite over the existing image when clear is off and sizes match.
  let pixels = result.pixels;
  if (!settings.clear && image.width === result.width && image.height === result.height) {
    const existing = imagePixels(image);
    pixels = new Uint8Array(existing);
    for (let i = 0; i < result.width * result.height; i++) {
      if (result.pixels[i * 4 + 3] === 0) continue;
      pixels.set(result.pixels.subarray(i * 4, i * 4 + 4), i * 4);
    }
  }
  image.width = result.width;
  image.height = result.height;
  image.colorSpace = result.colorSpace;
  setImagePixels(image, pixels);
  return {
    image,
    bake: {
      type: result.type,
      width: result.width,
      height: result.height,
      coverage: result.coverage,
      texelsWritten: result.texelsWritten,
      faces: result.faces,
      uvMap: result.uvMap,
      colorSpace: result.colorSpace,
      warnings: result.warnings,
      durationMs: Math.round(performance.now() - started),
    },
  };
}

export const bakingProcedures = {
  bakeCatalogue: protectedProcedure.query(() => ({ types: BAKE_TYPE_CATALOGUE })),
  bake: protectedProcedure.input(bakeInput).mutation(async ({ ctx, input }) => {
    const row = await loadScene(ctx.session.user.id, input.sceneId);
    const document = row.document as BlenderSceneDocument;
    normalizeMaterials(document);
    const { image, bake } = writeBake(
      document,
      input.objectId,
      input.imageId,
      input.sourceObjectIds,
      input.settings,
    );
    const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
    return { scene, image, bake, images: document.images ?? [] };
  }),
  bakeAll: protectedProcedure
    .input(
      bakeInput.extend({
        types: z.array(z.enum(BAKE_TYPES)).min(1).max(BAKE_TYPES.length),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      normalizeMaterials(document);
      const results = input.types.map(
        (type) =>
          writeBake(document, input.objectId, undefined, input.sourceObjectIds, {
            ...input.settings,
            type,
          }).bake,
      );
      const scene = await saveDocument(ctx.session.user.id, input.sceneId, document);
      return { scene, results, images: document.images ?? [] };
    }),
};
