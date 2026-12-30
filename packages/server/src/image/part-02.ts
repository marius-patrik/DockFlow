import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  assignProfile,
  colorReadout,
  convertColorMode,
  convertToProfile,
  exportPdf,
  histogram,
  proofPreview,
  runAction,
  saveForWeb,
  separations,
} from '../image-color';
import {
  convertToSmartObject,
  layersWithSmartFiltersRendered,
  mergeLayers,
  rasterizeLayer,
  selectionMask,
} from '../image-core';
import { convertLayerBitDepth } from '../image-depth';
import {
  applyFilterToLayer,
  applyRetouchStroke,
  contentAwareFillLayer,
  type FilterId,
  patchLayer,
} from '../image-filters';
import {
  listFonts,
  listGlyphs,
  renderFrameLayer,
  renderPathLayer,
  renderShapeLayer,
  renderTextLayer,
} from '../image-type-shape';
import { protectedProcedure } from '../procedure';
import {
  filterIdInput,
  filterParamsInput,
  frameParamsInput,
  idInput,
  layerInput,
  layerOf,
  load,
  mutate,
  pathInput,
  rgbInput,
  shapeParamsInput,
  textParamsInput,
} from './shared';

export const imageProceduresPart02 = {
  rasterizeLayer: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      const layer = layerOf(doc, input.layerId);
      if (layer.kind === 'adjustment' || layer.kind === 'fill' || layer.styles) {
        const baked = await mergeLayers(doc, [layer], layer.name);
        doc.layers[i] = { ...baked, id: layer.id };
      } else if (layer.smartFilters?.some((filter) => filter.enabled)) {
        // Rasterising bakes the smart stack into the layer source
        // (exact-float on a master), keeping mask/opacity/blend.
        const [rendered] = await layersWithSmartFiltersRendered(
          [{ ...layer, visible: true }],
          doc.width,
          doc.height,
        );
        if (!rendered) throw new Error('smart-filter render produced no layer');
        doc.layers[i] = { ...rasterizeLayer(rendered), visible: layer.visible };
      } else doc.layers[i] = rasterizeLayer(layer);
      return doc;
    }),
  ),
  stampVisible: protectedProcedure.input(idInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, async (doc) => {
      doc.layers.push(await mergeLayers(doc, doc.layers, 'Stamp Visible'));
      return doc;
    }),
  ),
  createComp: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().min(1).max(200) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        doc.comps = [
          ...(doc.comps ?? []),
          {
            id: crypto.randomUUID(),
            name: input.name,
            state: Object.fromEntries(
              doc.layers.map((l) => [l.id, { visible: l.visible, opacity: l.opacity }]),
            ),
          },
        ];
        return doc;
      }),
    ),
  applyComp: protectedProcedure
    .input(z.object({ id: z.string(), compId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const comp = doc.comps?.find((c) => c.id === input.compId);
        if (comp)
          for (const layer of doc.layers) {
            const state = comp.state[layer.id];
            if (state) Object.assign(layer, state);
          }
        return doc;
      }),
    ),
  deleteComp: protectedProcedure
    .input(z.object({ id: z.string(), compId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        doc.comps = (doc.comps ?? []).filter((c) => c.id !== input.compId);
        return doc;
      }),
    ),
  applyFilter: protectedProcedure
    .input(
      layerInput.extend({
        filter: filterIdInput,
        params: filterParamsInput,
        /** Non-destructive: append to the smart-filter stack (converts to smart). */
        asSmartFilter: z.boolean().optional(),
        opacity: z.number().min(0).max(1).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        const layer = layerOf(doc, input.layerId);
        if (input.asSmartFilter) {
          const smart = layer.kind === 'smart' ? layer : convertToSmartObject(layer);
          smart.smartFilters = [
            ...(smart.smartFilters ?? []),
            {
              id: crypto.randomUUID(),
              filter: input.filter as FilterId,
              params: omitUndefined(input.params),
              enabled: true,
              opacity: input.opacity ?? 1,
            },
          ];
          doc.layers[i] = smart;
        } else {
          doc.layers[i] = await applyFilterToLayer(
            layer,
            input.filter as FilterId,
            omitUndefined(input.params),
            selectionMask(doc),
          );
        }
        return doc;
      }),
    ),
  updateSmartFilter: protectedProcedure
    .input(
      layerInput.extend({
        filterId: z.string(),
        params: filterParamsInput.optional(),
        enabled: z.boolean().optional(),
        opacity: z.number().min(0).max(1).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const entry = layerOf(doc, input.layerId).smartFilters?.find(
          (f) => f.id === input.filterId,
        );
        if (entry) {
          if (input.params) entry.params = { ...entry.params, ...input.params };
          if (input.enabled !== undefined) entry.enabled = input.enabled;
          if (input.opacity !== undefined) entry.opacity = input.opacity;
        }
        return doc;
      }),
    ),
  deleteSmartFilter: protectedProcedure
    .input(layerInput.extend({ filterId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const layer = layerOf(doc, input.layerId);
        layer.smartFilters = (layer.smartFilters ?? []).filter((f) => f.id !== input.filterId);
        return doc;
      }),
    ),
  moveSmartFilter: protectedProcedure
    .input(layerInput.extend({ filterId: z.string(), direction: z.enum(['up', 'down']) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        const filters = layerOf(doc, input.layerId).smartFilters ?? [];
        const i = filters.findIndex((f) => f.id === input.filterId);
        const j = input.direction === 'up' ? i - 1 : i + 1;
        if (i >= 0 && j >= 0 && j < filters.length)
          [filters[i], filters[j]] = [filters[j]!, filters[i]!];
        return doc;
      }),
    ),
  clearSmartFilters: protectedProcedure.input(layerInput).mutation(({ ctx, input }) =>
    mutate(ctx.session.user.id, input.id, (doc) => {
      layerOf(doc, input.layerId).smartFilters = [];
      return doc;
    }),
  ),
  retouchStroke: protectedProcedure
    .input(
      layerInput.extend({
        tool: z.enum([
          'clone',
          'heal',
          'spot-heal',
          'blur',
          'sharpen',
          'smudge',
          'dodge',
          'burn',
          'sponge-saturate',
          'sponge-desaturate',
          'liquify-forward',
          'liquify-twirl',
          'liquify-pucker',
          'liquify-bloat',
          'red-eye',
        ]),
        points: z
          .array(z.object({ x: z.number(), y: z.number() }))
          .min(1)
          .max(10000),
        size: z.number().min(1).max(1000),
        hardness: z.number().min(0).max(1),
        strength: z.number().min(0).max(1),
        source: z.object({ x: z.number(), y: z.number() }).optional(),
        range: z.enum(['shadows', 'midtones', 'highlights']).optional(),
        amount: z.number().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await applyRetouchStroke(
          layerOf(doc, input.layerId),
          omitUndefined(input),
          selectionMask(doc),
        );
        return doc;
      }),
    ),
  contentAwareFill: protectedProcedure
    .input(layerInput.extend({ output: z.enum(['current', 'new-layer']).optional() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const mask = selectionMask(doc);
        if (!mask) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select an area first' });
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        const filled = await contentAwareFillLayer(layerOf(doc, input.layerId), mask);
        if (input.output === 'new-layer')
          doc.layers.splice(i + 1, 0, {
            ...filled,
            id: crypto.randomUUID(),
            name: 'Content-Aware Fill',
          });
        else doc.layers[i] = filled;
        return doc;
      }),
    ),
  patch: protectedProcedure
    .input(
      layerInput.extend({
        offset: z.object({ x: z.number(), y: z.number() }).nullable(),
        transparent: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const mask = selectionMask(doc);
        if (!mask) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Select an area first' });
        const i = doc.layers.findIndex((l) => l.id === input.layerId);
        doc.layers[i] = await patchLayer(
          layerOf(doc, input.layerId),
          mask,
          input.offset,
          input.transparent,
        );
        return doc;
      }),
    ),
  // --- Colour + print (slice 5) ---
  convertMode: protectedProcedure
    .input(
      idInput.extend({
        mode: z.enum([
          'rgb',
          'grayscale',
          'cmyk',
          'lab',
          'indexed',
          'duotone',
          'bitmap',
          'multichannel',
        ]),
        flatten: z.boolean().optional(),
        colors: z.number().int().min(2).max(256).optional(),
        dither: z.enum(['none', 'diffusion', 'pattern']).optional(),
        method: z.enum(['threshold', 'diffusion', 'pattern', 'halftone']).optional(),
        threshold: z.number().min(0).max(255).optional(),
        inkLimit: z.number().min(100).max(400).optional(),
        inks: z
          .array(z.object({ color: rgbInput, gamma: z.number().min(0.1).max(5).optional() }))
          .max(4)
          .optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) =>
        convertColorMode(doc, input.mode, omitUndefined(input)),
      ),
    ),
  setBitDepth: protectedProcedure
    .input(idInput.extend({ bitDepth: z.union([z.literal(8), z.literal(16), z.literal(32)]) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        // Real conversion: masters clamp/drop/gain per layer, the
        // document depth follows (8-bit drops masters, 16 clamps HDR
        // into range, 32 keeps it).
        doc.layers = await Promise.all(
          doc.layers.map((layer) =>
            convertLayerBitDepth(layer, input.bitDepth, doc.width, doc.height),
          ),
        );
        doc.bitDepth = input.bitDepth;
        return doc;
      }),
    ),
  assignProfile: protectedProcedure
    .input(idInput.extend({ profile: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']) }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => assignProfile(doc, input.profile)),
    ),
  convertProfile: protectedProcedure
    .input(
      idInput.extend({
        profile: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']),
        intent: z.enum(['perceptual', 'relative', 'saturation', 'absolute']).optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) =>
        convertToProfile(doc, input.profile, input.intent),
      ),
    ),
  setProof: protectedProcedure
    .input(
      idInput.extend({
        proof: z
          .object({
            simulate: z.enum(['cmyk', 'srgb', 'adobe-rgb', 'prophoto', 'display-p3']),
            intent: z.enum(['perceptual', 'relative', 'saturation', 'absolute']),
            simulatePaper: z.boolean(),
            simulateBlackInk: z.boolean(),
            gamutWarning: z.boolean(),
          })
          .nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => ({ ...doc, proof: input.proof })),
    ),
  proofPreview: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
    return proofPreview(
      doc,
      doc.proof ?? {
        simulate: 'cmyk',
        intent: 'relative',
        simulatePaper: false,
        simulateBlackInk: false,
        gamutWarning: false,
      },
    );
  }),
  histogram: protectedProcedure
    .input(idInput)
    .mutation(async ({ ctx, input }) => histogram(await load(ctx.session.user.id, input.id))),
  colorReadout: protectedProcedure
    .input(rgbInput)
    .query(({ input }) => colorReadout(input.r, input.g, input.b)),
  separations: protectedProcedure
    .input(idInput.extend({ inkLimit: z.number().min(100).max(400).optional() }))
    .mutation(async ({ ctx, input }) =>
      separations(await load(ctx.session.user.id, input.id), input.inkLimit),
    ),
  saveForWeb: protectedProcedure
    .input(
      idInput.extend({
        format: z.enum(['jpeg', 'png', 'gif', 'webp']),
        quality: z.number().int().min(1).max(100).optional(),
        width: z.number().int().min(1).max(16384).optional(),
        colors: z.number().int().min(2).max(256).optional(),
        matte: rgbInput.optional(),
        convertToSrgb: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const out = await saveForWeb(doc, omitUndefined(input));
      const ext = input.format === 'jpeg' ? 'jpg' : input.format;
      return {
        name: `${doc.name.replace(/\.[^.]+$/, '')}.${ext}`,
        dataBase64: out.buffer.toString('base64'),
        bytes: out.bytes,
        width: out.width,
        height: out.height,
      };
    }),
  exportPdf: protectedProcedure
    .input(
      idInput.extend({
        marks: z.boolean().optional(),
        outputIntent: z.string().max(120).optional(),
        quality: z.number().int().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      return {
        name: `${doc.name.replace(/\.[^.]+$/, '')}.pdf`,
        dataBase64: (await exportPdf(doc, omitUndefined(input))).toString('base64'),
      };
    }),
  runAction: protectedProcedure
    .input(
      idInput.extend({
        steps: z
          .array(
            z.discriminatedUnion('kind', [
              z.object({
                kind: z.literal('adjust'),
                brightness: z.number().min(-1).max(1).optional(),
                contrast: z.number().min(-1).max(1).optional(),
                saturation: z.number().min(-1).max(1).optional(),
                hue: z.number().min(-180).max(180).optional(),
                invert: z.boolean().optional(),
                grayscale: z.boolean().optional(),
              }),
              z.object({
                kind: z.literal('filter'),
                filter: filterIdInput,
                params: filterParamsInput.optional(),
              }),
              z.object({
                kind: z.literal('resize'),
                width: z.number().int().min(1).max(16384),
                height: z.number().int().min(1).max(16384),
              }),
              z.object({
                kind: z.literal('convertMode'),
                mode: z.enum([
                  'rgb',
                  'grayscale',
                  'cmyk',
                  'lab',
                  'indexed',
                  'duotone',
                  'bitmap',
                  'multichannel',
                ]),
                colors: z.number().int().min(2).max(256).optional(),
              }),
              z.object({
                kind: z.literal('convertProfile'),
                profile: z.enum(['srgb', 'adobe-rgb', 'prophoto', 'display-p3']),
                intent: z.enum(['perceptual', 'relative', 'saturation', 'absolute']).optional(),
              }),
              z.object({ kind: z.literal('flatten') }),
            ]),
          )
          .min(1)
          .max(100),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => runAction(doc, input.steps as never)),
    ),
  batchExport: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.string()).min(1).max(50),
        format: z.enum(['jpeg', 'png', 'gif', 'webp']),
        quality: z.number().int().min(1).max(100).optional(),
        width: z.number().int().min(1).max(16384).optional(),
        nameTemplate: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const files = [];
      for (const [index, id] of input.ids.entries()) {
        const doc = await load(ctx.session.user.id, id);
        const out = await saveForWeb(doc, omitUndefined(input));
        const ext = input.format === 'jpeg' ? 'jpg' : input.format;
        const base = doc.name.replace(/\.[^.]+$/, '');
        const name = (input.nameTemplate ?? '{name}')
          .replaceAll('{name}', base)
          .replaceAll('{serial}', String(index + 1).padStart(3, '0'));
        files.push({
          name: `${name}.${ext}`,
          dataBase64: out.buffer.toString('base64'),
          bytes: out.bytes,
        });
      }
      return { files };
    }),
  fonts: protectedProcedure.query(() =>
    listFonts().map((f) => ({ family: f.family, styles: f.styles.map((s) => s.style) })),
  ),
  glyphs: protectedProcedure
    .input(
      z.object({
        family: z.string().max(100),
        query: z.string().max(100).default(''),
        offset: z.number().int().min(0).default(0),
        limit: z.number().int().min(1).max(500).default(120),
      }),
    )
    .query(({ input }) => listGlyphs(input.family, input.query, input.offset, input.limit)),
  addTextLayer: protectedProcedure
    .input(z.object({ id: z.string(), text: textParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const { pngBase64 } = await renderTextLayer(doc, omitUndefined(input.text));
        doc.layers.push({
          id: crypto.randomUUID(),
          name: input.text.text.split('\n')[0]?.slice(0, 40) || 'Type',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          kind: 'text',
          text: omitUndefined(input.text),
          pngBase64,
        });
        return doc;
      }),
    ),
  updateText: protectedProcedure
    .input(layerInput.extend({ text: textParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        layer.kind = 'text';
        layer.text = input.text;
        layer.pngBase64 = (await renderTextLayer(doc, omitUndefined(input.text))).pngBase64;
        return doc;
      }),
    ),
  addShapeLayer: protectedProcedure
    .input(z.object({ id: z.string(), shape: shapeParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        doc.layers.push({
          id: crypto.randomUUID(),
          name: `Shape (${input.shape.shape})`,
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          kind: 'shape',
          shape: omitUndefined(input.shape),
          pngBase64: await renderShapeLayer(doc, omitUndefined(input.shape)),
        });
        return doc;
      }),
    ),
  updateShape: protectedProcedure
    .input(layerInput.extend({ shape: shapeParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        layer.kind = 'shape';
        layer.shape = input.shape;
        layer.pngBase64 = await renderShapeLayer(doc, omitUndefined(input.shape));
        return doc;
      }),
    ),
  addFrameLayer: protectedProcedure
    .input(z.object({ id: z.string(), frame: frameParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        doc.layers.push({
          id: crypto.randomUUID(),
          name: 'Frame',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          kind: 'frame',
          frame: omitUndefined(input.frame),
          pngBase64: await renderFrameLayer(doc, omitUndefined(input.frame)),
        });
        return doc;
      }),
    ),
  updateFrame: protectedProcedure
    .input(layerInput.extend({ frame: frameParamsInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const layer = layerOf(doc, input.layerId);
        layer.kind = 'frame';
        layer.frame = input.frame;
        layer.pngBase64 = await renderFrameLayer(doc, omitUndefined(input.frame));
        return doc;
      }),
    ),
  savePath: protectedProcedure
    .input(z.object({ id: z.string(), name: z.string().min(1).max(100), path: pathInput }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        doc.paths = [
          ...(doc.paths ?? []),
          { id: crypto.randomUUID(), name: input.name, ...input.path },
        ];
        return doc;
      }),
    ),
  deletePath: protectedProcedure
    .input(z.object({ id: z.string(), pathId: z.string() }))
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, (doc) => {
        doc.paths = (doc.paths ?? []).filter((p) => p.id !== input.pathId);
        return doc;
      }),
    ),
  strokePath: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        pathId: z.string().optional(),
        path: pathInput.optional(),
        color: rgbInput,
        width: z.number().min(0.1).max(500),
        fill: rgbInput.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      mutate(ctx.session.user.id, input.id, async (doc) => {
        const path = input.path
          ? { id: 'inline', name: 'Path', ...input.path }
          : doc.paths?.find((p) => p.id === input.pathId);
        if (!path) throw new TRPCError({ code: 'NOT_FOUND', message: 'Path not found' });
        doc.layers.push({
          id: crypto.randomUUID(),
          name: `${path.name} (stroked)`,
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: await renderPathLayer(doc, path, {
            stroke: { color: input.color, width: input.width },
            fill: input.fill,
          }),
        });
        return doc;
      }),
    ),
};
