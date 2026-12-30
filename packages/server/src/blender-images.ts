import { randomUUID } from 'node:crypto';
import { applyImageOperator } from '@dockflow/client/lib/blender/apply-image-operator';
import { applyPaintSlotOperator } from '@dockflow/client/lib/blender/apply-paint-slot-operator';
import { defaultImage } from '@dockflow/client/lib/blender/default-image';
import { findImage } from '@dockflow/client/lib/blender/find-image';
import { imageStatistics } from '@dockflow/client/lib/blender/image-statistics';
import { MAX_IMAGE_SIZE } from '@dockflow/client/lib/blender/images';
import { normalizeImage } from '@dockflow/client/lib/blender/normalize-image';
import { normalizeMaterials } from '@dockflow/client/lib/blender/normalize-materials';
import { paintTextureStroke } from '@dockflow/client/lib/blender/paint-texture-stroke';
import { sampleImage } from '@dockflow/client/lib/blender/sample-image';
import { samplePaintChannel } from '@dockflow/client/lib/blender/sample-paint-channel';
import type { BlenderSceneDocument, Vec3 } from '@dockflow/client/lib/blender/scene-types';
import { setImagePixels } from '@dockflow/client/lib/blender/set-image-pixels';
import { uniqueImageName } from '@dockflow/client/lib/blender/unique-image-name';
import { TRPCError } from '@trpc/server';
import sharp from 'sharp';
import { z } from 'zod';
import { loadScene } from './load-scene';
import { protectedProcedure } from './procedure';
import { saveDocument } from './save-document';

/** Image data-block + texture paint procedures (slice 23),
 * spread into the blender router so they auto-project as MCP
 * tools. Upload decoding (sharp) and paint strokes run
 * server-side on the scene document. */

const sceneRef = z.object({ sceneId: z.number().int() });
const vec3 = z.tuple([z.number().finite(), z.number().finite(), z.number().finite()]);
const unit = z.number().finite().min(0).max(1);
const imagePatch = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  width: z.number().int().min(1).max(MAX_IMAGE_SIZE).optional(),
  height: z.number().int().min(1).max(MAX_IMAGE_SIZE).optional(),
  generatedType: z.enum(['blank', 'uvGrid', 'colorGrid']).optional(),
  generatedColor: z.tuple([unit, unit, unit, unit]).optional(),
  colorSpace: z.enum(['sRGB', 'linear', 'nonColor', 'acescg']).optional(),
  alphaMode: z.enum(['straight', 'premultiplied', 'none']).optional(),
  interpolation: z.enum(['linear', 'closest', 'cubic', 'smart']).optional(),
  extension: z.enum(['repeat', 'clip', 'extend', 'mirror']).optional(),
  fakeUser: z.boolean().optional(),
  filepath: z.string().max(500).optional(),
});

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
      message: error instanceof Error ? error.message : 'Image operator failed',
    });
  }
  normalizeMaterials(document);
  const scene = await saveDocument(userId, sceneId, document);
  return {
    scene,
    images: document.images ?? [],
    materials: document.materials ?? [],
    statistics: imageStatistics(document),
    ...extra,
  };
}

function requireImage(document: BlenderSceneDocument, ref: string) {
  const image = findImage(document, ref);
  if (!image) throw new TRPCError({ code: 'NOT_FOUND', message: 'Image not found' });
  return image;
}

export const imageProcedures = {
  images: protectedProcedure.input(sceneRef).query(async ({ ctx, input }) => {
    const row = await loadScene(ctx.session.user.id, input.sceneId);
    const document = row.document as BlenderSceneDocument;
    normalizeMaterials(document);
    return { images: document.images ?? [], statistics: imageStatistics(document) };
  }),
  imageCreate: protectedProcedure
    .input(
      sceneRef.extend({
        name: z.string().trim().min(1).max(200).optional(),
        width: z.number().int().min(1).max(MAX_IMAGE_SIZE).default(256),
        height: z.number().int().min(1).max(MAX_IMAGE_SIZE).default(256),
        generatedType: z.enum(['blank', 'uvGrid', 'colorGrid']).default('blank'),
        generatedColor: z.tuple([unit, unit, unit, unit]).optional(),
        colorSpace: z.enum(['sRGB', 'linear', 'nonColor', 'acescg']).optional(),
        alphaMode: z.enum(['straight', 'premultiplied', 'none']).optional(),
        filepath: z.string().max(500).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateDocument(ctx.session.user.id, input.sceneId, (document) => {
        const images = document.images ?? [];
        const image = defaultImage(
          `image:${randomUUID()}`,
          uniqueImageName(images, input.name ?? 'Image'),
          {
            width: input.width,
            height: input.height,
            generatedType: input.generatedType,
            ...(input.generatedColor ? { generatedColor: input.generatedColor } : {}),
            ...(input.colorSpace ? { colorSpace: input.colorSpace } : {}),
            ...(input.alphaMode ? { alphaMode: input.alphaMode } : {}),
            ...(input.filepath ? { filepath: input.filepath, source: 'external' as const } : {}),
          },
        );
        images.push(image);
        document.images = images;
        return { image };
      }),
    ),
  imageUpload: protectedProcedure
    .input(
      sceneRef.extend({
        name: z.string().trim().min(1).max(200),
        // ~8 MB of base64; decoded + downscaled server-side.
        dataBase64: z.string().min(1).max(11_000_000),
        colorSpace: z.enum(['sRGB', 'linear', 'nonColor', 'acescg']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      let decoded: { data: Buffer; width: number; height: number };
      try {
        const raw = Buffer.from(input.dataBase64, 'base64');
        const result = await sharp(raw)
          .resize(MAX_IMAGE_SIZE, MAX_IMAGE_SIZE, { fit: 'inside', withoutEnlargement: true })
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
        decoded = { data: result.data, width: result.info.width, height: result.info.height };
      } catch {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Could not decode image upload' });
      }
      return mutateDocument(ctx.session.user.id, input.sceneId, (document) => {
        const images = document.images ?? [];
        const image = defaultImage(`image:${randomUUID()}`, uniqueImageName(images, input.name), {
          width: decoded.width,
          height: decoded.height,
          source: 'packed',
          ...(input.colorSpace ? { colorSpace: input.colorSpace } : {}),
        });
        setImagePixels(image, new Uint8Array(decoded.data));
        images.push(image);
        document.images = images;
        return { image };
      });
    }),
  imageUpdate: protectedProcedure
    .input(sceneRef.extend({ imageId: z.string().min(1).max(100), image: imagePatch }))
    .mutation(async ({ ctx, input }) =>
      mutateDocument(ctx.session.user.id, input.sceneId, (document) => {
        const image = requireImage(document, input.imageId);
        const resized =
          (input.image.width !== undefined && input.image.width !== image.width) ||
          (input.image.height !== undefined && input.image.height !== image.height);
        const merged = normalizeImage({ ...image, ...input.image, id: image.id });
        if (input.image.name && input.image.name !== image.name) {
          merged.name = uniqueImageName(
            (document.images ?? []).filter((i) => i.id !== image.id),
            input.image.name,
          );
        }
        // Resizing a packed image drops pixels back to generated;
        // the size is the data-block's, pixels follow it.
        if (resized) delete merged.pixelsBase64;
        Object.assign(image, merged);
        return { image };
      }),
    ),
  imageOperator: protectedProcedure
    .input(
      sceneRef.extend({
        operator: z.enum([
          'duplicate',
          'delete',
          'purgeUnused',
          'toggleFakeUser',
          'pack',
          'reload',
        ]),
        imageId: z.string().max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateDocument(ctx.session.user.id, input.sceneId, (document) => ({
        images: applyImageOperator(
          document,
          input.operator,
          input.imageId,
          `image:${randomUUID()}`,
        ),
      })),
    ),
  imageSample: protectedProcedure
    .input(
      sceneRef.extend({
        imageId: z.string().min(1).max(100),
        uv: z.tuple([z.number().finite(), z.number().finite()]),
      }),
    )
    .query(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      normalizeMaterials(document);
      const image = requireImage(document, input.imageId);
      return { sample: sampleImage(image, input.uv) };
    }),
  paintSlotOperator: protectedProcedure
    .input(
      sceneRef.extend({
        materialId: z.string().min(1).max(100),
        operator: z.enum([
          'add',
          'remove',
          'duplicate',
          'moveUp',
          'moveDown',
          'setActive',
          'update',
        ]),
        index: z.number().int().min(0).max(63).optional(),
        slot: z
          .object({
            name: z.string().trim().min(1).max(200).optional(),
            channel: z
              .enum(['baseColor', 'roughness', 'metallic', 'normal', 'emission'])
              .optional(),
            imageId: z.string().max(100).nullable().optional(),
            blendMode: z
              .enum([
                'mix',
                'multiply',
                'add',
                'subtract',
                'overlay',
                'screen',
                'darken',
                'lighten',
              ])
              .optional(),
            opacity: unit.optional(),
            uvMap: z.string().max(100).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateDocument(ctx.session.user.id, input.sceneId, (document) => {
        const material = (document.materials ?? []).find((m) => m.id === input.materialId);
        if (!material) throw new TRPCError({ code: 'NOT_FOUND', message: 'Material not found' });
        const paintSlots = applyPaintSlotOperator(document, material, input.operator, {
          ...(input.index !== undefined ? { index: input.index } : {}),
          ...(input.slot ? { slot: input.slot } : {}),
          newId: `paint-slot:${randomUUID()}`,
        });
        return { material, paintSlots };
      }),
    ),
  texturePaintStroke: protectedProcedure
    .input(
      sceneRef.extend({
        imageId: z.string().max(100).optional(),
        materialId: z.string().max(100).optional(),
        slotIndex: z.number().int().min(0).max(63).optional(),
        points: z
          .array(z.tuple([z.number().finite(), z.number().finite()]))
          .min(1)
          .max(4096),
        radius: z.number().finite().min(0.001).max(1).default(0.05),
        color: vec3.default([1, 0, 0]),
        strength: unit.default(1),
        blendMode: z
          .enum(['mix', 'multiply', 'add', 'subtract', 'overlay', 'screen', 'darken', 'lighten'])
          .default('mix'),
        falloff: unit.default(0.5),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      mutateDocument(ctx.session.user.id, input.sceneId, (document) => {
        let imageRef = input.imageId;
        if (!imageRef && input.materialId) {
          const material = (document.materials ?? []).find((m) => m.id === input.materialId);
          if (!material) throw new TRPCError({ code: 'NOT_FOUND', message: 'Material not found' });
          const slot = material.paintSlots?.[input.slotIndex ?? material.activePaintSlot ?? 0];
          if (!slot?.imageId) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Active paint slot has no image',
            });
          }
          imageRef = slot.imageId;
        }
        if (!imageRef) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'imageId or materialId required' });
        }
        const image = requireImage(document, imageRef);
        const touched = paintTextureStroke(image, {
          points: input.points,
          radius: input.radius,
          color: input.color as Vec3,
          strength: input.strength,
          blendMode: input.blendMode,
          falloff: input.falloff,
        });
        return { image, touched };
      }),
    ),
  paintChannelSample: protectedProcedure
    .input(
      sceneRef.extend({
        materialId: z.string().min(1).max(100),
        channel: z.enum(['baseColor', 'roughness', 'metallic', 'normal', 'emission']),
        uv: z.tuple([z.number().finite(), z.number().finite()]),
        base: vec3.optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const row = await loadScene(ctx.session.user.id, input.sceneId);
      const document = row.document as BlenderSceneDocument;
      normalizeMaterials(document);
      const material = (document.materials ?? []).find((m) => m.id === input.materialId);
      if (!material) throw new TRPCError({ code: 'NOT_FOUND', message: 'Material not found' });
      return {
        color: samplePaintChannel(
          document,
          material,
          input.channel,
          input.uv,
          (input.base as Vec3 | undefined) ?? material.principled.baseColor,
        ),
      };
    }),
};
