import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import {
  applyBrushStroke,
  blankLayer,
  createDocument,
  exportPng,
  type ImageDocument,
  importImage,
  openPsd,
  savePsd,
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
const idInput = z.object({ id: z.string().max(64) });
const b64 = z.string().max(96 * 1024 * 1024);

export const imageRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    try {
      const files = await readdir(dirFor(ctx.session.user.id));
      const docs = await Promise.all(
        files
          .filter((f) => f.endsWith('.json'))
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
      }),
    )
    .mutation(async ({ ctx, input }) =>
      store(ctx.session.user.id, await createDocument(input.name, input.width, input.height)),
    ),
  delete: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await rm(fileFor(ctx.session.user.id, input.id), { force: true });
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
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      doc.layers.push(await blankLayer(doc, input.name ?? `Layer ${doc.layers.length}`));
      return store(ctx.session.user.id, doc);
    }),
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
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const layer = doc.layers.find((l) => l.id === input.layerId);
      if (!layer) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
      Object.assign(
        layer,
        Object.fromEntries(
          Object.entries(input).filter(
            ([k, v]) => !['id', 'layerId'].includes(k) && v !== undefined,
          ),
        ),
      );
      return store(ctx.session.user.id, doc);
    }),
  deleteLayer: protectedProcedure
    .input(z.object({ id: z.string(), layerId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      doc.layers = doc.layers.filter((l) => l.id !== input.layerId);
      return store(ctx.session.user.id, doc);
    }),
  moveLayer: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        layerId: z.string(),
        direction: z.enum(['up', 'down']),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      const j = input.direction === 'up' ? i + 1 : i - 1;
      if (i >= 0 && j >= 0 && j < doc.layers.length) {
        [doc.layers[i], doc.layers[j]] = [doc.layers[j]!, doc.layers[i]!];
      }
      return store(ctx.session.user.id, doc);
    }),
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
        color: z.object({
          r: z.number().int().min(0).max(255),
          g: z.number().int().min(0).max(255),
          b: z.number().int().min(0).max(255),
        }),
        opacity: z.number().min(0).max(1),
        erase: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const doc = await load(ctx.session.user.id, input.id);
      const i = doc.layers.findIndex((l) => l.id === input.layerId);
      if (i < 0) throw new TRPCError({ code: 'NOT_FOUND', message: 'Layer not found' });
      doc.layers[i] = await applyBrushStroke(doc.layers[i]!, doc, input);
      return store(ctx.session.user.id, doc);
    }),
});
