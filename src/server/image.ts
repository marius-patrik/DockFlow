import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  addLayerMask,
  adjustLayer,
  applyBrushStroke,
  applyLayerMask,
  blankLayer,
  createDocument,
  cropDocument,
  duplicateLayer,
  exportImage,
  exportPng,
  fillLayer,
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
  trimDocument,
} from './image-core';
import { protectedProcedure, t } from './procedure';

/** Image editor router. Every procedure auto-exposes as an MCP tool
 * (dockflow_image_*) via build-tool-registry introspection. */
const root = join(process.cwd(), 'data', 'image-docs');
const dirFor = (userId: string) => join(root, userId.replace(/[^\w-]/g, ''));
const fileFor = (userId: string, id: string) =>
  join(dirFor(userId), `${id.replace(/[^\w-]/g, '')}.json`);
async function load(userId: string, id: string): Promise<ImageDocument> {
  try {
    return JSON.parse(await readFile(fileFor(userId, id), 'utf8')) as ImageDocument;
  } catch {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Image document not found' });
  }
}
async function store(userId: string, doc: ImageDocument): Promise<ImageDocument> {
  doc.updatedAt = new Date().toISOString();
  await mkdir(dirFor(userId), { recursive: true });
  await writeFile(fileFor(userId, doc.id), JSON.stringify(doc));
  return doc;
}
const historyFileFor = (userId: string, id: string) =>
  join(dirFor(userId), `${id.replace(/[^\w-]/g, '')}.history.json`);
interface History {
  undo: ImageDocument[];
  redo: ImageDocument[];
}
async function loadHistory(userId: string, id: string): Promise<History> {
  try {
    return JSON.parse(await readFile(historyFileFor(userId, id), 'utf8')) as History;
  } catch {
    return { undo: [], redo: [] };
  }
}
async function storeHistory(userId: string, id: string, history: History) {
  await mkdir(dirFor(userId), { recursive: true });
  await writeFile(historyFileFor(userId, id), JSON.stringify(history));
}
/** Every document mutation records the prior state (cap 30) for undo/redo. */
async function mutate(
  userId: string,
  id: string,
  fn: (doc: ImageDocument) => Promise<ImageDocument> | ImageDocument,
): Promise<ImageDocument> {
  const doc = await load(userId, id);
  const history = await loadHistory(userId, id);
  history.undo.push(doc);
  history.undo = history.undo.slice(-30);
  history.redo = [];
  const next = await fn(doc);
  await storeHistory(userId, id, history);
  return store(userId, next);
}
const layerOf = (doc: ImageDocument, layerId: string) => {
  const layer = doc.layers.find((l) => l.id === layerId);
  if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
  return layer;
};
const idInput = z.object({ id: z.string().max(64) });
const layerInput = z.object({ id: z.string(), layerId: z.string() });
const rgbInput = z.object({
  r: z.number().int().min(0).max(255),
  g: z.number().int().min(0).max(255),
  b: z.number().int().min(0).max(255),
});
const b64 = z.string().max(96 * 1024 * 1024);

export const imageRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    try {
      const files = await readdir(dirFor(ctx.session.user.id));
      const docs = await Promise.all(
        files
          .filter((f) => f.endsWith('.json') && !f.endsWith('.history.json'))
          .map(
            async (f) =>
              JSON.parse(
                await readFile(join(dirFor(ctx.session.user.id), f), 'utf8'),
              ) as ImageDocument,
          ),
      );
      return docs
        .map(({ layers: _layers, ...rest }) => ({ ...rest, layerCount: _layers.length }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch {
      return [];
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
        await createDocument(input.name, input.width, input.height, input),
      ),
    ),
  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await rm(fileFor(ctx.session.user.id, input.id), { force: true });
    await rm(historyFileFor(ctx.session.user.id, input.id), { force: true });
    return { ok: true };
  }),
  openPsd: protectedProcedure
    .input(z.object({ name: z.string().max(200), dataBase64: b64 }))
    .mutation(async ({ ctx, input }) =>
      store(
        ctx.session.user.id,
        await openPsd(input.name, Buffer.from(input.dataBase64, 'base64')),
      ),
    ),
  importImage: protectedProcedure
    .input(z.object({ name: z.string().max(200), dataBase64: b64 }))
    .mutation(async ({ ctx, input }) =>
      store(
        ctx.session.user.id,
        await importImage(input.name, Buffer.from(input.dataBase64, 'base64')),
      ),
    ),
  savePsd: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const doc = await load(ctx.session.user.id, input.id);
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
          .enum(['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten'])
          .optional(),
        maskEnabled: z.boolean().optional(),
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
        doc.layers[i] = await applyBrushStroke(doc.layers[i]!, doc, input);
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
        doc.layers[i] = await gradientFill(layerOf(doc, input.layerId), doc, input);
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
        doc.layers[i] = await adjustLayer(layerOf(doc, input.layerId), doc, input);
        return doc;
      }),
    ),
  exportImage: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        format: z.enum(['png', 'jpeg', 'webp', 'tiff', 'gif', 'avif']),
        quality: z.number().int().min(1).max(100).optional(),
        scale: z.number().min(0.05).max(8).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const ext = input.format === 'jpeg' ? 'jpg' : input.format;
      return {
        name: `${doc.name.replace(/\.[^.]+$/, '')}.${ext}`,
        dataBase64: (await exportImage(doc, input.format, input.quality, input.scale)).toString(
          'base64',
        ),
      };
    }),
  historyState: protectedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const history = await loadHistory(ctx.session.user.id, input.id);
    return { undoDepth: history.undo.length, redoDepth: history.redo.length };
  }),
  undo: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    const history = await loadHistory(userId, input.id);
    const previous = history.undo.pop();
    if (!previous) return load(userId, input.id);
    history.redo.push(await load(userId, input.id));
    await storeHistory(userId, input.id, history);
    return store(userId, previous);
  }),
  redo: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const userId = ctx.session.user.id;
    const history = await loadHistory(userId, input.id);
    const next = history.redo.pop();
    if (!next) return load(userId, input.id);
    history.undo.push(await load(userId, input.id));
    await storeHistory(userId, input.id, history);
    return store(userId, next);
  }),
});
