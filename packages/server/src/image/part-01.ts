/** Image router procedures, part 1 of 11 — merged by ../image.ts. */
import { readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { effectiveRole } from '@dockflow/plugin-image/functions/image-collaboration';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { deleteCollaborationState, listCollaborationStates } from '../image-collaboration';
import {
  addLayerMask,
  adjustLayer,
  adjustmentLayer,
  applyBrushStroke,
  applyLayerMask,
  blankLayer,
  convertToSmartObject,
  createDocument,
  cropDocument,
  duplicateLayer,
  exportImage,
  exportPng,
  fillLayer,
  fillLayerFromParams,
  gradientFill,
  type ImageDocument,
  importImage,
  invertLayerMask,
  mergeLayers,
  openPsd,
  resizeCanvas,
  resizeImage,
  rotateDocument,
  sampleColor,
  savePsd,
  transformLayer,
  trimDocument,
} from '../image-core';
import { honourProfileOnOpen, loadColourPolicy } from '../image-icc';
import { imageKeysetPage } from '../image-keyset-page';
import { protectedProcedure } from '../procedure';
import {
  b64,
  dirFor,
  fileFor,
  historyFileFor,
  historyOptionsOf,
  idInput,
  layerInput,
  layerOf,
  load,
  mutate,
  readDocFile,
  requireAccess,
  rgbInput,
  store,
} from './shared';

export const imageProceduresPart01 = {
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
      const userId = ctx.session.user.id;
      let own: ImageDocument[] = [];
      try {
        const files = await readdir(dirFor(userId));
        own = await Promise.all(
          files
            .filter(
              (f) => f.endsWith('.json') && !f.endsWith('.history.json') && !f.startsWith('_'),
            )
            .map(
              async (f) =>
                JSON.parse(await readFile(join(dirFor(userId), f), 'utf8')) as ImageDocument,
            ),
        );
      } catch (error) {
        ignoreCaughtError(
          'list in image',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        own = [];
      }
      // Slice 13: documents shared with this account ride the same list.
      const shared: { doc: ImageDocument; ownerId: string; role: string }[] = [];
      for (const state of await listCollaborationStates()) {
        if (state.ownerId === userId) continue;
        const role = effectiveRole(state, { id: userId, email: ctx.session.user.email });
        if (!role) continue;
        const doc = await readDocFile(state.ownerId, state.documentId);
        if (doc) shared.push({ doc, ownerId: state.ownerId, role });
      }
      const ownIds = new Set(own.map((d) => d.id));
      const summaries = [
        ...own.map((doc) => ({ doc, ownerId: userId, role: 'owner' })),
        ...shared.filter((s) => !ownIds.has(s.doc.id)),
      ].map(({ doc: { layers: _layers, ...rest }, ownerId, role }) => ({
        ...rest,
        layerCount: _layers.length,
        ownerId,
        sharedRole: role,
      }));
      // Keyset pagination on (updatedAt, id) desc (database.md §22):
      // summaries carry document metadata, so the page cap is 100 and
      // the panel pages through the whole list. Malformed cursors
      // refuse BAD_REQUEST instead of restarting from the first page.
      try {
        return imageKeysetPage(summaries, { cursor: input?.cursor, limit: input?.limit ?? 50 });
      } catch {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
      }
    }),
  get: protectedProcedure
    .input(idInput)
    .query(({ ctx, input }) => load(ctx.session.user.id, input.id)),
  create: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(200),
        width: z.number().int().min(1).max(16384),
        height: z.number().int().min(1).max(16384),
        background: z.enum(['white', 'black', 'transparent', 'color']).optional(),
        backgroundColor: rgbInput.optional(),
        resolution: z.number().min(1).max(2400).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      store(
        ctx.session.user.id,
        await createDocument(input.name, input.width, input.height, omitUndefined(input)),
      ),
    ),
  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const access = await requireAccess(ctx.session.user.id, input.id);
    if (access.role !== 'owner') {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'Only the owner can delete this document',
      });
    }
    await rm(fileFor(access.ownerId, input.id), { force: true });
    await rm(historyFileFor(access.ownerId, input.id), { force: true });
    await deleteCollaborationState(input.id);
    return { ok: true };
  }),
  openPsd: protectedProcedure
    .input(
      z.object({
        name: z.string().max(200),
        dataBase64: b64,
        profileAction: z.enum(['use-embedded', 'convert', 'assign', 'discard']).optional(),
        workingSpace: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const buffer = Buffer.from(input.dataBase64, 'base64');
      const opened = await openPsd(input.name, buffer);
      const honoured = await honourProfileOnOpen(opened, 'psd', buffer, {
        action: input.profileAction,
        workingSpaceId: input.workingSpace,
        policy: await loadColourPolicy(ctx.session.user.id),
      });
      return store(ctx.session.user.id, honoured.doc);
    }),
  importImage: protectedProcedure
    .input(z.object({ name: z.string().max(200), dataBase64: b64 }))
    .mutation(async ({ ctx, input }) =>
      store(
        ctx.session.user.id,
        await importImage(input.name, Buffer.from(input.dataBase64, 'base64')),
      ),
    ),
  savePsd: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    let doc = await load(ctx.session.user.id, input.id);
    if (historyOptionsOf(doc).snapshotOnSave) {
      doc = await mutate(
        ctx.session.user.id,
        input.id,
        (d) => {
          d.snapshots = [
            ...(d.snapshots ?? []),
            {
              id: crypto.randomUUID(),
              name: `Saved ${new Date().toISOString()}`,
              kind: 'full' as const,
              createdAt: new Date().toISOString(),
              width: d.width,
              height: d.height,
              layers: structuredClone(d.layers),
              selection: d.selection ?? null,
            },
          ].slice(-50);
          return d;
        },
        'Snapshot on save',
      );
    }
    return {
      name: `${doc.name.replace(/\.psd$/i, '')}.psd`,
      dataBase64: (await savePsd(doc)).toString('base64'),
    };
  }),
  exportPng: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return {
      name: `${doc.name.replace(/\.(psd|png)$/i, '')}.png`,
      dataBase64: (await exportPng(doc)).toString('base64'),
    };
  }),
  addLayer: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().max(200).optional() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        doc.layers.push(await blankLayer(doc, input.name ?? `Layer ${doc.layers.length}`));
        return doc;
      }),
    ),
  updateLayer: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        name: z.string().max(200).optional(),
        visible: z.boolean().optional(),
        opacity: z.number().min(0).max(1).optional(),
        blendMode: z
          .enum([
            'normal',
            'dissolve',
            'darken',
            'multiply',
            'color-burn',
            'linear-burn',
            'darker-color',
            'lighten',
            'screen',
            'color-dodge',
            'linear-dodge',
            'lighter-color',
            'overlay',
            'soft-light',
            'hard-light',
            'vivid-light',
            'linear-light',
            'pin-light',
            'hard-mix',
            'difference',
            'exclusion',
            'subtract',
            'divide',
            'hue',
            'saturation',
            'color',
            'luminosity',
          ])
          .optional(),
        maskEnabled: z.boolean().optional(),
        clipped: z.boolean().optional(),
        fillOpacity: z.number().min(0).max(1).optional(),
        locked: z.boolean().optional(),
        colorLabel: z.string().max(32).nullable().optional(),
        groupId: z.string().max(64).nullable().optional(),
        groupName: z.string().max(200).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        Object.assign(
          layerOf(doc, input.layerId),
          Object.fromEntries(
            Object.entries(input).filter(
              ([k, v]) => !['id', 'layerId'].includes(k) && v !== undefined,
            ),
          ),
        );
        return doc;
      }),
    ),
  deleteLayer: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      doc.layers = doc.layers.filter((l) => l.id !== input.layerId);
      return doc;
    }),
  ),
  duplicateLayer: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      doc.layers.splice(i + 1, 0, duplicateLayer(layerOf(doc, input.layerId)));
      return doc;
    }),
  ),
  moveLayer: protectedProcedure
    .input(z.object({ id: z.string(), layerId: z.string(), direction: z.enum(['up', 'down']) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        const j = input.direction === 'up' ? i + 1 : i - 1;
        if (i >= 0 && j >= 0 && j < doc.layers.length)
          [doc.layers[i], doc.layers[j]] = [doc.layers[j]!, doc.layers[i]!];
        return doc;
      }),
    ),
  mergeDown: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      if (i <= 0) return doc;
      const merged = await mergeLayers(
        doc,
        [doc.layers[i - 1]!, doc.layers[i]!],
        doc.layers[i]!.name,
      );
      doc.layers.splice(i - 1, 2, merged);
      return doc;
    }),
  ),
  flatten: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      doc.layers = [await mergeLayers(doc, doc.layers, 'Background')];
      return doc;
    }),
  ),
  brushStroke: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        points: z
          .array(z.object({ x: z.number(), y: z.number() }))
          .min(1)
          .max(10000),
        size: z.number().min(1).max(1000),
        hardness: z.number().min(0).max(1),
        color: rgbInput,
        opacity: z.number().min(0).max(1),
        erase: z.boolean().optional(),
        target: z.enum(['layer', 'mask']).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        if (i < 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
        doc.layers[i] = await applyBrushStroke(doc.layers[i]!, doc, omitUndefined(input));
        return doc;
      }),
    ),
  fill: protectedProcedure
    .input(layerInput.extend({ color: rgbInput, opacity: z.number().min(0).max(1) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await fillLayer(
          layerOf(doc, input.layerId),
          doc,
          input.color,
          input.opacity,
        );
        return doc;
      }),
    ),
  gradient: protectedProcedure
    .input(
      layerInput.extend({
        from: z.object({ x: z.number(), y: z.number() }),
        to: z.object({ x: z.number(), y: z.number() }),
        colorA: rgbInput,
        colorB: rgbInput,
        style: z.enum(['linear', 'radial']),
        opacity: z.number().min(0).max(1),
        reverse: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await gradientFill(layerOf(doc, input.layerId), doc, omitUndefined(input));
        return doc;
      }),
    ),
  sampleColor: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        x: z.number(),
        y: z.number(),
        size: z.number().int().min(1).max(101).optional(),
        layerId: z.string().optional(),
      }),
    )
    .query(async ({ ctx, input }) =>
      sampleColor(
        await load(ctx.session.user.id, input.id),
        input.x,
        input.y,
        input.size ?? 1,
        input.layerId,
      ),
    ),
  setSelection: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        selection: z
          .object({
            kind: z.enum(['rect', 'ellipse', 'polygon']),
            x: z.number(),
            y: z.number(),
            width: z.number().min(0),
            height: z.number().min(0),
            points: z
              .array(z.object({ x: z.number(), y: z.number() }))
              .max(10000)
              .optional(),
            inverted: z.boolean().optional(),
            feather: z.number().min(0).max(250).optional(),
          })
          .nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      doc.selection = input.selection;
      return store(ctx.session.user.id, doc);
    }),
  invertSelection: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    if (doc.selection) doc.selection.inverted = !doc.selection.inverted;
    return store(ctx.session.user.id, doc);
  }),
  addMask: protectedProcedure
    .input(layerInput.extend({ mode: z.enum(['reveal', 'hide', 'selection']) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await addLayerMask(layerOf(doc, input.layerId), doc, input.mode);
        return doc;
      }),
    ),
  applyMask: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      doc.layers[i] = await applyLayerMask(layerOf(doc, input.layerId));
      return doc;
    }),
  ),
  deleteMask: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      layerOf(doc, input.layerId).maskPngBase64 = null;
      return doc;
    }),
  ),
  invertMask: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      doc.layers[i] = await invertLayerMask(layerOf(doc, input.layerId));
      return doc;
    }),
  ),
  crop: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        x: z.number(),
        y: z.number(),
        width: z.number().min(1),
        height: z.number().min(1),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) =>
        cropDocument(doc, input.x, input.y, input.width, input.height),
      ),
    ),
  resizeImage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        width: z.number().int().min(1).max(16384),
        height: z.number().int().min(1).max(16384),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => resizeImage(doc, input.width, input.height)),
    ),
  resizeCanvas: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        width: z.number().int().min(1).max(16384),
        height: z.number().int().min(1).max(16384),
        anchor: z.enum(['nw', 'n', 'ne', 'w', 'center', 'e', 'sw', 's', 'se']).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) =>
        resizeCanvas(doc, input.width, input.height, input.anchor),
      ),
    ),
  rotate: protectedProcedure
    .input(z.object({ id: z.string(), op: z.enum(['cw', 'ccw', '180', 'flipH', 'flipV']) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => rotateDocument(doc, input.op)),
    ),
  trim: protectedProcedure
    .input(idInput)
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => trimDocument(doc)),
    ),
  adjust: protectedProcedure
    .input(
      layerInput.extend({
        brightness: z.number().min(-1).max(1).optional(),
        contrast: z.number().min(-1).max(1).optional(),
        saturation: z.number().min(-1).max(2).optional(),
        hue: z.number().min(-180).max(180).optional(),
        invert: z.boolean().optional(),
        grayscale: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await adjustLayer(layerOf(doc, input.layerId), doc, omitUndefined(input));
        return doc;
      }),
    ),
  exportImage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        format: z.enum(['png', 'jpeg', 'webp', 'tiff', 'gif', 'avif', 'exr', 'hdr']),
        quality: z.number().int().min(1).max(100).optional(),
        scale: z.number().min(0.05).max(8).optional(),
        exrPixelType: z.enum(['half', 'float']).optional(),
        exrCompression: z.enum(['none', 'rle', 'zips', 'zip']).optional(),
        exrAlpha: z.boolean().optional(),
        hdrRle: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const ext = input.format === 'jpeg' ? 'jpg' : input.format;
      return {
        name: `${doc.name.replace(/\.[^.]+$/, '')}.${ext}`,
        dataBase64: (
          await exportImage(doc, input.format, input.quality, input.scale, {
            exrPixelType: input.exrPixelType,
            exrCompression: input.exrCompression,
            exrAlpha: input.exrAlpha,
            hdrRle: input.hdrRle,
          })
        ).toString('base64'),
      };
    }),

  composite: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return { dataBase64: (await exportPng(doc)).toString('base64') };
  }),
  addAdjustmentLayer: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        type: z.enum([
          'brightness-contrast',
          'levels',
          'curves',
          'exposure',
          'vibrance',
          'hue-saturation',
          'color-balance',
          'black-white',
          'photo-filter',
          'channel-mixer',
          'invert',
          'posterize',
          'threshold',
          'gradient-map',
          'color-lookup',
          'selective-color',
          'shadows-highlights',
          'hdr-toning',
          'desaturate',
          'match-color',
          'replace-color',
          'equalize',
          'variations',
        ]),
        params: z.record(z.string(), z.unknown()).default({}),
        clipped: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = await adjustmentLayer(doc, input.type, input.params as never);
        layer.clipped = input.clipped;
        doc.layers.push(layer);
        return doc;
      }),
    ),
  updateAdjustment: protectedProcedure
    .input(layerInput.extend({ params: z.record(z.string(), z.unknown()) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const layer = layerOf(doc, input.layerId);
        if (layer.adjustment) layer.adjustment.params = input.params as never;
        return doc;
      }),
    ),
  addFillLayer: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        fill: z.object({
          type: z.enum(['solid', 'gradient']),
          color: rgbInput,
          colorB: rgbInput.optional(),
          angle: z.number().optional(),
          style: z.enum(['linear', 'radial']).optional(),
          reverse: z.boolean().optional(),
        }),
        clipped: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = await fillLayerFromParams(doc, omitUndefined(input.fill));
        layer.clipped = input.clipped;
        doc.layers.push(layer);
        return doc;
      }),
    ),
  updateFill: protectedProcedure
    .input(
      layerInput.extend({
        fill: z.object({
          type: z.enum(['solid', 'gradient']),
          color: rgbInput,
          colorB: rgbInput.optional(),
          angle: z.number().optional(),
          style: z.enum(['linear', 'radial']).optional(),
          reverse: z.boolean().optional(),
        }),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        layerOf(doc, input.layerId).fill = input.fill;
        return doc;
      }),
    ),
  setLayerStyle: protectedProcedure
    .input(layerInput.extend({ styles: z.record(z.string(), z.unknown()).nullable() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        layerOf(doc, input.layerId).styles = (input.styles ?? undefined) as never;
        return doc;
      }),
    ),
  transformLayer: protectedProcedure
    .input(
      layerInput.extend({
        dx: z.number().optional(),
        dy: z.number().optional(),
        scaleX: z.number().min(0.01).max(20).optional(),
        scaleY: z.number().min(0.01).max(20).optional(),
        rotate: z.number().optional(),
        flipH: z.boolean().optional(),
        flipV: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await transformLayer(
          layerOf(doc, input.layerId),
          doc,
          omitUndefined(input),
        );
        return doc;
      }),
    ),
  convertToSmartObject: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      doc.layers[i] = convertToSmartObject(layerOf(doc, input.layerId));
      return doc;
    }),
  ),
};
