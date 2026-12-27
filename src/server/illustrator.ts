import { existsSync, readFileSync } from 'node:fs';
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { illustratorDocuments } from '../db/schema';
import {
  addUsedColorsToSwatches,
  deleteUnusedSwatches,
  recolorDocument,
  remapDocumentColors,
  usedColors,
} from '../lib/illustrator/appearance';
import { harmonyColors } from '../lib/illustrator/colour';
import {
  flattenSubpath,
  normalizeDocument,
  type Subpath,
  type VectorNode,
} from '../lib/illustrator/model';
import { exportSvg, importSvg, parsePathData } from '../lib/illustrator/svg';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { jsonObjectWithinBytes } from './bounded-json';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * Illustrator editor server (docs/plans/illustrator-editor.md): document
 * persistence, Clipper2 WASM booleans/offset, HarfBuzz WASM text shaping,
 * SVG import/export. Every procedure is auto-exposed as an MCP tool
 * (dockflow_illustrator_*) by the MCP registry introspection.
 */
const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024;
const documentInput = jsonObjectWithinBytes(MAX_DOCUMENT_BYTES);
const nameInput = z.string().trim().min(1).max(200);
const ringsInput = z.array(z.array(z.tuple([z.number(), z.number()])).max(20000)).max(512);

function toClient(row: typeof illustratorDocuments.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    document: normalizeDocument(row.document),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// --- Clipper2 WASM -------------------------------------------------------
interface ClipperModule {
  PathsD: new () => {
    push_back(p: unknown): void;
    size(): number;
    get(i: number): { size(): number; get(j: number): { x: number; y: number } };
    delete(): void;
  };
  PathD: new () => { push_back(p: unknown): void };
  PointD: new (x: number, y: number, z: number) => unknown;
  FillRule: { NonZero: unknown };
  JoinType: { Round: unknown; Miter: unknown; Square: unknown };
  EndType: { Polygon: unknown };
  UnionD(
    a: unknown,
    b: unknown,
    fill: unknown,
    precision: number,
  ): InstanceType<ClipperModule['PathsD']>;
  IntersectD(a: unknown, b: unknown, fill: unknown, precision: number): object;
  DifferenceD(a: unknown, b: unknown, fill: unknown, precision: number): object;
  XorD(a: unknown, b: unknown, fill: unknown, precision: number): object;
  InflatePathsD(
    paths: unknown,
    delta: number,
    join: unknown,
    end: unknown,
    miter: number,
    precision: number,
    arc: number,
  ): object;
}
let clipperPromise: Promise<ClipperModule> | null = null;
function loadClipper(): Promise<ClipperModule> {
  clipperPromise ??= import(
    // @ts-expect-error clipper2-wasm ships no types; shape is ClipperModule
    'clipper2-wasm/dist/es/clipper2z.js'
  ).then((m) => (m.default as () => Promise<ClipperModule>)());
  return clipperPromise;
}
type Ring = [number, number][];
function toPaths(c: ClipperModule, rings: Ring[]) {
  const paths = new c.PathsD();
  for (const ring of rings) {
    const path = new c.PathD();
    for (const [x, y] of ring) path.push_back(new c.PointD(x, y, 0));
    paths.push_back(path);
  }
  return paths;
}
function fromPaths(paths: {
  size(): number;
  get(i: number): { size(): number; get(j: number): { x: number; y: number } };
}): Ring[] {
  const rings: Ring[] = [];
  for (let i = 0; i < paths.size(); i++) {
    const path = paths.get(i);
    const ring: Ring = [];
    for (let j = 0; j < path.size(); j++) {
      const p = path.get(j);
      ring.push([p.x, p.y]);
    }
    if (ring.length >= 3) rings.push(ring);
  }
  return rings;
}
const ringsToSubpaths = (rings: Ring[]): Subpath[] =>
  rings.map((ring) => ({ closed: true, anchors: ring.map(([x, y]) => ({ point: { x, y } })) }));

// --- HarfBuzz shaping ----------------------------------------------------
const FONT_CANDIDATES = [
  process.env.ILLUSTRATOR_FONT,
  '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
].filter((p): p is string => Boolean(p));
async function shapeText(text: string): Promise<{ subpaths: Subpath[]; advance: number }> {
  const fontPath = FONT_CANDIDATES.find((p) => existsSync(p));
  if (!fontPath)
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'No server font available for shaping',
    });
  const hb = await import('harfbuzzjs');
  const data = readFileSync(fontPath);
  const blob = new hb.Blob(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  const face = new hb.Face(blob, 0);
  const font = new hb.Font(face);
  const upem = face.upem || 1000;
  const buffer = new hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  hb.shape(font, buffer);
  const infos = buffer.getGlyphInfos();
  const positions = buffer.getGlyphPositions();
  const subpaths: Subpath[] = [];
  let cursor = 0;
  infos.forEach((info, i) => {
    const pos = positions[i];
    const pathData = font.glyphToPath(info.codepoint);
    if (pathData) {
      for (const sp of parsePathData(pathData)) {
        subpaths.push({
          closed: sp.closed,
          anchors: sp.anchors.map((a) => ({
            point: {
              x: (cursor + pos.xOffset + a.point.x) / upem,
              y: (pos.yOffset + a.point.y) / upem,
            },
            inHandle: a.inHandle
              ? {
                  x: (cursor + pos.xOffset + a.inHandle.x) / upem,
                  y: (pos.yOffset + a.inHandle.y) / upem,
                }
              : undefined,
            outHandle: a.outHandle
              ? {
                  x: (cursor + pos.xOffset + a.outHandle.x) / upem,
                  y: (pos.yOffset + a.outHandle.y) / upem,
                }
              : undefined,
          })),
        });
      }
    }
    cursor += pos.xAdvance;
  });
  return { subpaths, advance: cursor / upem };
}

export const illustratorRouter = t.router({
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(illustratorDocuments)
      .where(eq(illustratorDocuments.userId, ctx.session.user.id))
      .orderBy(desc(illustratorDocuments.updatedAt));
    return rows.map(toClient);
  }),
  create: protectedProcedure
    .input(z.object({ name: nameInput, document: documentInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(illustratorDocuments)
        .values({
          userId: ctx.session.user.id,
          name: input.name,
          document: normalizeDocument(input.document),
        })
        .returning();
      return toClient(row);
    }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: nameInput.optional(),
        document: documentInput.optional(),
        baseUpdatedAt: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const where = and(
        eq(illustratorDocuments.id, input.id),
        eq(illustratorDocuments.userId, ctx.session.user.id),
      );
      if (input.baseUpdatedAt) {
        const [current] = await db
          .select({ updatedAt: illustratorDocuments.updatedAt })
          .from(illustratorDocuments)
          .where(where)
          .limit(1);
        assertWriteBaseCurrent(input.baseUpdatedAt, current?.updatedAt);
      }
      const [row] = await db
        .update(illustratorDocuments)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.document !== undefined ? { document: normalizeDocument(input.document) } : {}),
          updatedAt: new Date(),
        })
        .where(where)
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Artwork not found' });
      return toClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(illustratorDocuments)
        .where(
          and(
            eq(illustratorDocuments.id, input.id),
            eq(illustratorDocuments.userId, ctx.session.user.id),
          ),
        );
      return { deleted: true };
    }),
  /** Pathfinder boolean over flattened rings (Clipper2, server-side). */
  boolean: protectedProcedure
    .input(
      z.object({
        op: z.enum(['union', 'intersect', 'difference', 'xor']),
        subject: ringsInput,
        clip: ringsInput,
      }),
    )
    .mutation(async ({ input }) => {
      const c = await loadClipper();
      const fn = {
        union: c.UnionD,
        intersect: c.IntersectD,
        difference: c.DifferenceD,
        xor: c.XorD,
      }[input.op];
      const result = fn.call(
        c,
        toPaths(c, input.subject),
        toPaths(c, input.clip),
        c.FillRule.NonZero,
        3,
      ) as never;
      const rings = fromPaths(result);
      return { rings, subpaths: ringsToSubpaths(rings) };
    }),
  /** Offset path (Clipper2 InflatePaths). */
  offset: protectedProcedure
    .input(z.object({ rings: ringsInput, delta: z.number().min(-10000).max(10000) }))
    .mutation(async ({ input }) => {
      const c = await loadClipper();
      const result = c.InflatePathsD(
        toPaths(c, input.rings),
        input.delta,
        c.JoinType.Round,
        c.EndType.Polygon,
        2,
        3,
        0.25,
      ) as never;
      const rings = fromPaths(result);
      return { rings, subpaths: ringsToSubpaths(rings) };
    }),
  /** Shape live text with HarfBuzz; returns glyph outline subpaths in em units. */
  shapeText: protectedProcedure
    .input(z.object({ text: z.string().min(1).max(2000) }))
    .mutation(async ({ input }) => shapeText(input.text)),
  importSvg: protectedProcedure
    .input(z.object({ svg: z.string().max(8 * 1024 * 1024), name: nameInput.optional() }))
    .mutation(async ({ input }) => ({ document: importSvg(input.svg, input.name) })),
  exportSvg: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => ({ svg: exportSvg(normalizeDocument(input.document)) })),
  /** Recolor Artwork: invert / grayscale / saturate / desaturate every paint. */
  recolor: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        mode: z.enum(['invert', 'grayscale', 'saturate', 'desaturate']),
      }),
    )
    .mutation(async ({ input }) => ({
      document: recolorDocument(normalizeDocument(input.document), input.mode),
    })),
  /** Recolor Artwork assign tab: exact colour-to-colour mapping. */
  remapColors: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        mapping: z.record(z.string().max(64), z.string().max(64)),
      }),
    )
    .mutation(async ({ input }) => ({
      document: remapDocumentColors(normalizeDocument(input.document), input.mapping),
    })),
  /** Colour Guide harmony generation from a base colour. */
  harmony: protectedProcedure
    .input(
      z.object({
        base: z.string().max(64),
        rule: z.enum(['complementary', 'analogous', 'monochromatic', 'triad', 'tetrad', 'shades']),
      }),
    )
    .mutation(async ({ input }) => ({ colors: harmonyColors(input.base, input.rule) })),
  usedColors: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => ({
      colors: usedColors(normalizeDocument(input.document)),
    })),
  addUsedColorsToSwatches: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => ({
      document: addUsedColorsToSwatches(normalizeDocument(input.document)),
    })),
  deleteUnusedSwatches: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => ({
      document: deleteUnusedSwatches(normalizeDocument(input.document)),
    })),
});

/** Flatten helper for MCP/agent callers building boolean inputs from nodes. */
export function nodeRings(node: VectorNode, subpaths: Subpath[]): Ring[] {
  void node;
  return subpaths
    .filter((sp) => sp.closed)
    .map((sp) => flattenSubpath(sp).map((p) => [p.x, p.y] as [number, number]));
}
