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
import {
  applyBrush,
  createBrush,
  deleteUnusedBrushes,
  expandBrushStrokes,
} from '../lib/illustrator/brushes';
import { harmonyColors } from '../lib/illustrator/colour';
import { expandAppearance, expandSymbolInstance } from '../lib/illustrator/evaluate';
import {
  flattenTransparency,
  makeClippingMask,
  makeOpacityMask,
  releaseClippingMask,
  releaseOpacityMask,
  setOpacityMaskOptions,
  setTransparency,
} from '../lib/illustrator/masks';
import {
  BLEND_MODES,
  type BrushDef,
  nodeSubpaths,
  normalizeDocument,
  type Subpath,
  type VectorNode,
} from '../lib/illustrator/model';
import {
  applyPathfinderOptions,
  normalizePathfinderOptions,
} from '../lib/illustrator/path-operations';
import {
  type AlignMode,
  addAnchorPoints,
  alignNodes,
  averageAnchors,
  cleanUpNodes,
  distributeNodes,
  joinNodes,
  makeCompoundPath,
  reflectMatrix,
  releaseCompoundPath,
  reverseSubpaths,
  rotateMatrix,
  selectionCentre,
  simplifySubpaths,
  transformNode,
} from '../lib/illustrator/path-ops';
import {
  fromClipperPaths,
  pathfinder,
  type Ring,
  toClipperPaths,
} from '../lib/illustrator/pathfinder';
import { exportSvg, importSvg } from '../lib/illustrator/svg';
import {
  applySymbolismTool,
  breakSymbolLink,
  createSymbolFromSelection,
  deleteUnusedSymbols,
  duplicateSymbol,
  expandSymbolSet,
  placeSymbolInstance,
  redefineSymbol,
  replaceSymbolInstances,
  symbolInstanceCount,
} from '../lib/illustrator/symbols';
import {
  changeCase,
  createOutlines,
  defaultCharacterAttrs,
  findReplaceInDocument,
  smartPunctuation,
  threadChain,
  transformDocumentText,
} from '../lib/illustrator/text';
import { omitUndefined } from '../lib/omit-undefined';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { jsonObjectWithinBytes } from './bounded-json';
import { illustratorAccessibilityProcedures } from './illustrator-accessibility';
import { illustratorAppearanceProcedures } from './illustrator-appearance';
import { illustratorAutomationProcedures } from './illustrator-automation';
import { illustratorColourProcedures } from './illustrator-colour';
import { illustratorCoreProcedures } from './illustrator-core';
import { illustratorDrawingProcedures } from './illustrator-drawing';
import { illustratorEffectsProcedures } from './illustrator-effects';
import { illustratorFormatFidelityProcedures } from './illustrator-format-fidelity';
import { illustratorVerificationProcedures } from './illustrator-verification';
import { illustratorFormatsProcedures } from './illustrator-formats';
import { illustratorGradientProcedures } from './illustrator-gradients';
import { illustratorI18nProcedures } from './illustrator-i18n';
import { illustratorLifecycleProcedures } from './illustrator-lifecycle';
import { illustratorLivePaintProcedures } from './illustrator-live-paint';
import { illustratorPathOperationsProcedures } from './illustrator-path-operations';
import { illustratorPatternProcedures } from './illustrator-patterns';
import { illustratorPreferencesProcedures } from './illustrator-preferences';
import { illustratorPrintProcedures } from './illustrator-print';
import { illustratorSelectionProcedures } from './illustrator-selection';
import { illustratorShapeProcedures } from './illustrator-shapes';
import { illustratorStrokeProcedures } from './illustrator-stroke';
import { illustratorStructureProcedures } from './illustrator-structure';
import { layoutTextNode, listFonts, listGlyphs, shapeTextSimple } from './illustrator-text';
import { illustratorTransformProcedures } from './illustrator-transforms';
import { illustratorTypeProcedures } from './illustrator-type';
import { illustratorVerificationProcedures } from './illustrator-verification';
import { illustratorViewProcedures } from './illustrator-view';
import { illustratorWebProcedures } from './illustrator-web';
import { illustratorWebDepthProcedures } from './illustrator-web-depth';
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
  FillRule: { NonZero: unknown; EvenOdd: unknown };
  JoinType: { Round: unknown; Miter: unknown; Square: unknown; Bevel: unknown };
  EndType: { Polygon: unknown; Butt: unknown; Round: unknown; Square: unknown; Joined: unknown };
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
  // clipper2-wasm ships no types; shape is ClipperModule.
  clipperPromise ??= import('clipper2-wasm/dist/es/clipper2z.js').then((m) =>
    (m.default as () => Promise<ClipperModule>)(),
  );
  return clipperPromise;
}
const toPaths = toClipperPaths;
const fromPaths = fromClipperPaths;
const ringsToSubpaths = (rings: Ring[]): Subpath[] =>
  rings.map((ring) => ({ closed: true, anchors: ring.map(([x, y]) => ({ point: { x, y } })) }));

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
  /** Offset path (Clipper2 InflatePaths) with join type + miter limit. */
  offset: protectedProcedure
    .input(
      z.object({
        rings: ringsInput,
        delta: z.number().min(-10000).max(10000),
        join: z.enum(['round', 'miter', 'bevel']).default('round'),
        miterLimit: z.number().min(1).max(100).default(4),
      }),
    )
    .mutation(async ({ input }) => {
      const c = await loadClipper();
      const join = { round: c.JoinType.Round, miter: c.JoinType.Miter, bevel: c.JoinType.Bevel }[
        input.join
      ];
      const result = c.InflatePathsD(
        toPaths(c, input.rings),
        input.delta,
        join,
        c.EndType.Polygon,
        input.miterLimit,
        3,
        0.25,
      ) as never;
      const rings = fromPaths(result);
      return { rings, subpaths: ringsToSubpaths(rings) };
    }),
  /**
   * Full Pathfinder set over bottom-to-top operands (parity §6). Returns
   * pieces with the operand index whose appearance each inherits;
   * `outline` pieces are stroked outlines of the divided faces.
   */
  pathfinder: protectedProcedure
    .input(
      z.object({
        op: z.enum([
          'unite',
          'minusFront',
          'minusBack',
          'intersect',
          'exclude',
          'divide',
          'trim',
          'merge',
          'crop',
          'outline',
        ]),
        operands: z.array(ringsInput).min(2).max(64),
        groupKeys: z.array(z.string().max(128)).max(64).default([]),
        options: z
          .object({
            precision: z.number().min(0).max(6).optional(),
            removeRedundantPoints: z.boolean().optional(),
            divideRemoveUnpainted: z.boolean().optional(),
            outlineRemoveUnpainted: z.boolean().optional(),
          })
          .optional(),
        painted: z.array(z.boolean()).max(64).default([]),
      }),
    )
    .mutation(async ({ input }) => {
      const c = await loadClipper();
      const pieces = applyPathfinderOptions(
        input.op,
        pathfinder(c, input.op, input.operands, input.groupKeys),
        normalizePathfinderOptions(input.options),
        input.painted,
      );
      return {
        pieces: pieces
          .filter((piece) => piece.rings.length > 0)
          .map((piece) => ({ ...piece, subpaths: ringsToSubpaths(piece.rings) })),
      };
    }),
  /** Outline Stroke: open/closed polylines → filled outline rings. */
  outlineStroke: protectedProcedure
    .input(
      z.object({
        lines: z
          .array(
            z.object({
              points: z
                .array(z.tuple([z.number(), z.number()]))
                .min(2)
                .max(20000),
              closed: z.boolean().default(false),
            }),
          )
          .min(1)
          .max(512),
        weight: z.number().min(0.01).max(10000),
        cap: z.enum(['butt', 'round', 'projecting']).default('butt'),
        join: z.enum(['round', 'miter', 'bevel']).default('miter'),
        miterLimit: z.number().min(1).max(100).default(4),
      }),
    )
    .mutation(async ({ input }) => {
      const c = await loadClipper();
      const join = { round: c.JoinType.Round, miter: c.JoinType.Miter, bevel: c.JoinType.Bevel }[
        input.join
      ];
      const rings: Ring[] = [];
      for (const line of input.lines) {
        const end = line.closed
          ? c.EndType.Joined
          : { butt: c.EndType.Butt, round: c.EndType.Round, projecting: c.EndType.Square }[
              input.cap
            ];
        const result = c.InflatePathsD(
          toPaths(c, [line.points]),
          input.weight / 2,
          join,
          end,
          input.miterLimit,
          3,
          0.25,
        ) as never;
        rings.push(...fromPaths(result));
      }
      return { rings, subpaths: ringsToSubpaths(rings) };
    }),
  /**
   * Document-level path/transform operations (parity §6/§14) over the
   * shared pure lib, so agents get exactly the panel's operations.
   */
  pathOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(128)).min(1).max(512),
        op: z.enum([
          'align-left',
          'align-centre-x',
          'align-right',
          'align-top',
          'align-centre-y',
          'align-bottom',
          'distribute-horizontal',
          'distribute-vertical',
          'flip-horizontal',
          'flip-vertical',
          'rotate-90',
          'rotate-180',
          'add-anchors',
          'reverse',
          'simplify',
          'join',
          'join-average',
          'average-both',
          'compound-make',
          'compound-release',
          'clean-up',
        ]),
        precision: z.number().min(0).max(100).default(80),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const selected = doc.nodes.filter((n) => input.ids.includes(n.id));
      if (selected.length === 0) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No matching objects' });
      }
      const rest = doc.nodes.filter((n) => !input.ids.includes(n.id));
      const centre = selectionCentre(selected);
      const replace = (nodes: VectorNode[]) => ({
        document: { ...doc, nodes: [...rest, ...nodes] },
      });
      const mapSubpaths = (fn: (sp: Subpath[]) => Subpath[]) =>
        selected.map((node) =>
          node.kind === 'path'
            ? { ...node, subpaths: fn(node.subpaths) }
            : {
                kind: 'path' as const,
                id: node.id,
                name: node.name,
                subpaths: fn(nodeSubpaths(node)),
                appearance: node.appearance,
                visible: node.visible,
                locked: node.locked,
              },
        );
      switch (input.op) {
        case 'align-left':
        case 'align-centre-x':
        case 'align-right':
        case 'align-top':
        case 'align-centre-y':
        case 'align-bottom':
          return replace(alignNodes(selected, input.op.slice(6) as AlignMode));
        case 'distribute-horizontal':
          return replace(distributeNodes(selected, 'horizontal'));
        case 'distribute-vertical':
          return replace(distributeNodes(selected, 'vertical'));
        case 'flip-horizontal':
          return replace(
            selected.map((n) => transformNode(n, reflectMatrix('horizontal', centre))),
          );
        case 'flip-vertical':
          return replace(selected.map((n) => transformNode(n, reflectMatrix('vertical', centre))));
        case 'rotate-90':
          return replace(selected.map((n) => transformNode(n, rotateMatrix(90, centre))));
        case 'rotate-180':
          return replace(selected.map((n) => transformNode(n, rotateMatrix(180, centre))));
        case 'add-anchors':
          return replace(mapSubpaths(addAnchorPoints));
        case 'reverse':
          return replace(mapSubpaths(reverseSubpaths));
        case 'simplify':
          return replace(mapSubpaths((sp) => simplifySubpaths(sp, input.precision)));
        case 'average-both':
          return replace(mapSubpaths((sp) => averageAnchors(sp, 'both')));
        case 'join':
        case 'join-average': {
          const joined = joinNodes(selected, input.op === 'join-average');
          return replace(joined ? [joined] : selected);
        }
        case 'compound-make': {
          const compound = makeCompoundPath(selected);
          return replace(compound ? [compound] : selected);
        }
        case 'compound-release':
          return replace(selected.flatMap((n) => releaseCompoundPath(n)));
        case 'clean-up':
          return { document: { ...doc, nodes: cleanUpNodes(doc.nodes) } };
      }
    }),
  /** Shape live text with HarfBuzz; returns glyph outline subpaths in em units. */
  shapeText: protectedProcedure
    .input(
      z.object({
        text: z.string().min(1).max(2000),
        fontFamily: z.string().max(100).optional(),
        features: z.record(z.string().max(8), z.boolean()).optional(),
      }),
    )
    .mutation(async ({ input }) =>
      shapeTextSimple(input.text, {
        ...defaultCharacterAttrs(),
        fontFamily: input.fontFamily ?? 'Noto Sans',
        features: input.features ?? {},
      }),
    ),
  /** Server font families/styles available to the Type panel. */
  fonts: protectedProcedure.query(async () =>
    listFonts().map((f) => ({ family: f.family, styles: f.styles.map((s) => s.style) })),
  ),
  /** Glyph browser: supported codepoints + OpenType features + variation axes. */
  glyphs: protectedProcedure
    .input(
      z.object({
        fontFamily: z.string().max(100).default('Noto Sans'),
        query: z.string().max(100).default(''),
        offset: z.number().int().min(0).max(100000).default(0),
        limit: z.number().int().min(1).max(500).default(120),
      }),
    )
    .query(async ({ input }) =>
      listGlyphs(input.fontFamily, input.query, input.offset, input.limit),
    ),
  /** Lay out one text node (wrap/align/justify/path/vertical) server-side. */
  layoutText: protectedProcedure
    .input(z.object({ document: documentInput, nodeId: z.string().max(200) }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const node = doc.nodes.find((n) => n.id === input.nodeId);
      if (!node || node.kind !== 'text')
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Text node not found' });
      const layout = await layoutTextNode(doc, node);
      return {
        document: {
          ...doc,
          nodes: doc.nodes.map((n) =>
            n.id === node.id
              ? {
                  ...n,
                  glyphSubpaths: layout.glyphSubpaths,
                  overflowText: layout.overflowText || undefined,
                }
              : n,
          ),
        },
        lines: layout.lines,
        overflowText: layout.overflowText,
        width: layout.width,
        height: layout.height,
      };
    }),
  /** Lay out a threaded chain: overflow flows node to node. */
  layoutThread: protectedProcedure
    .input(z.object({ document: documentInput, nodeId: z.string().max(200) }))
    .mutation(async ({ input }) => {
      let doc = normalizeDocument(input.document);
      const chain = threadChain(doc, input.nodeId);
      let carry = '';
      for (const [index, node] of chain.entries()) {
        const text = index === 0 ? node.text : carry;
        const layout = await layoutTextNode(doc, { ...node, text });
        carry = layout.overflowText;
        doc = {
          ...doc,
          nodes: doc.nodes.map((n) =>
            n.id === node.id && n.kind === 'text'
              ? {
                  ...n,
                  text: index === 0 ? n.text : text,
                  glyphSubpaths: layout.glyphSubpaths,
                  overflowText: index === chain.length - 1 && carry ? carry : undefined,
                }
              : n,
          ),
        };
      }
      return { document: doc, overflowText: carry };
    }),
  /** Create Outlines for selected text nodes (appearance preserved). */
  createOutlines: protectedProcedure
    .input(z.object({ document: documentInput, nodeIds: z.array(z.string().max(200)).max(512) }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const ids = new Set(input.nodeIds);
      return {
        document: {
          ...doc,
          nodes: doc.nodes.map((n) => (ids.has(n.id) && n.kind === 'text' ? createOutlines(n) : n)),
        },
      };
    }),
  /** Document text ops: change case, smart punctuation, find/replace. */
  textOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        op: z.enum(['upper', 'lower', 'title', 'sentence', 'smart-punctuation', 'find-replace']),
        nodeIds: z.array(z.string().max(200)).max(512).optional(),
        find: z.string().max(500).optional(),
        replace: z.string().max(500).optional(),
        caseSensitive: z.boolean().optional(),
        wholeWord: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      if (input.op === 'find-replace') {
        const result = findReplaceInDocument(
          doc,
          input.find ?? '',
          input.replace ?? '',
          omitUndefined({
            caseSensitive: input.caseSensitive,
            wholeWord: input.wholeWord,
          }),
        );
        return { document: result.document, count: result.count };
      }
      const fn =
        input.op === 'smart-punctuation'
          ? smartPunctuation
          : (text: string) =>
              changeCase(text, input.op as 'upper' | 'lower' | 'title' | 'sentence');
      return { document: transformDocumentText(doc, fn, input.nodeIds), count: 0 };
    }),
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
  /** Brushes (§11): create from artwork/scratch, apply/remove, expand. */
  createBrush: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        kind: z.enum(['calligraphic', 'scatter', 'art', 'pattern', 'bristle']),
        name: nameInput,
        sourceIds: z.array(z.string().max(200)).max(512).default([]),
      }),
    )
    .mutation(async ({ input }) => {
      const result = createBrush(
        normalizeDocument(input.document),
        input.kind,
        input.name,
        input.sourceIds,
      );
      return { document: result.document, brush: result.brush };
    }),
  applyBrush: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        brushId: z.string().max(200).nullable(),
      }),
    )
    .mutation(async ({ input }) => ({
      document: applyBrush(normalizeDocument(input.document), input.ids, input.brushId),
    })),
  /** Edit a brush definition; every stroke using it re-renders live. */
  updateBrush: protectedProcedure
    .input(z.object({ document: documentInput, brush: z.record(z.string(), z.unknown()) }))
    .mutation(async ({ input }) => {
      const doc = normalizeDocument(input.document);
      const brush = input.brush as unknown as BrushDef;
      return {
        document: {
          ...doc,
          brushes: doc.brushes.map((b) => (b.id === brush.id ? { ...b, ...brush } : b)),
        },
      };
    }),
  deleteUnusedBrushes: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => ({
      document: deleteUnusedBrushes(normalizeDocument(input.document)),
    })),
  expandBrushStrokes: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: expandBrushStrokes(normalizeDocument(input.document), input.ids),
    })),
  /** Symbols (§12): create/place/break/replace/redefine/symbolism. */
  createSymbol: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        name: nameInput,
        kind: z.enum(['static', 'dynamic']).default('dynamic'),
      }),
    )
    .mutation(async ({ input }) => {
      const result = createSymbolFromSelection(
        normalizeDocument(input.document),
        input.ids,
        input.name,
        input.kind,
      );
      return { document: result.document, symbol: result.symbol, instanceId: result.instanceId };
    }),
  placeSymbol: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        symbolId: z.string().max(200),
        x: z.number(),
        y: z.number(),
      }),
    )
    .mutation(async ({ input }) => {
      const result = placeSymbolInstance(normalizeDocument(input.document), input.symbolId, {
        x: input.x,
        y: input.y,
      });
      return { document: result.document, instanceId: result.instanceId };
    }),
  breakSymbolLink: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: breakSymbolLink(normalizeDocument(input.document), input.ids, expandSymbolInstance),
    })),
  replaceSymbol: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        symbolId: z.string().max(200),
      }),
    )
    .mutation(async ({ input }) => ({
      document: replaceSymbolInstances(
        normalizeDocument(input.document),
        input.ids,
        input.symbolId,
      ),
    })),
  redefineSymbol: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        symbolId: z.string().max(200),
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: redefineSymbol(normalizeDocument(input.document), input.symbolId, input.ids),
    })),
  duplicateSymbol: protectedProcedure
    .input(z.object({ document: documentInput, symbolId: z.string().max(200) }))
    .mutation(async ({ input }) => ({
      document: duplicateSymbol(normalizeDocument(input.document), input.symbolId),
    })),
  deleteUnusedSymbols: protectedProcedure
    .input(z.object({ document: documentInput }))
    .mutation(async ({ input }) => ({
      document: deleteUnusedSymbols(normalizeDocument(input.document)),
    })),
  symbolInstanceCount: protectedProcedure
    .input(z.object({ document: documentInput, symbolId: z.string().max(200) }))
    .mutation(async ({ input }) => ({
      count: symbolInstanceCount(normalizeDocument(input.document), input.symbolId),
    })),
  symbolism: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        tool: z.enum([
          'sprayer',
          'shifter',
          'scruncher',
          'sizer',
          'spinner',
          'stainer',
          'screener',
          'styler',
        ]),
        x: z.number(),
        y: z.number(),
        diameter: z.number().min(1).max(10000).default(120),
        intensity: z.number().min(0).max(100).default(50),
        density: z.number().min(0).max(100).default(50),
        symbolId: z.string().max(200).optional(),
        color: z.string().max(64).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const result = applySymbolismTool(
        normalizeDocument(input.document),
        input.tool,
        { x: input.x, y: input.y },
        omitUndefined({
          diameter: input.diameter,
          intensity: input.intensity,
          density: input.density,
          symbolId: input.symbolId,
          color: input.color,
        }),
      );
      return { document: result.document, setId: result.setId ?? null };
    }),
  expandSymbolSet: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: expandSymbolSet(normalizeDocument(input.document), input.ids),
    })),
  /** Masks + transparency (§16). */
  makeClippingMask: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(2).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: makeClippingMask(normalizeDocument(input.document), input.ids),
    })),
  releaseClippingMask: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: releaseClippingMask(normalizeDocument(input.document), input.ids),
    })),
  makeOpacityMask: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(2).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: makeOpacityMask(normalizeDocument(input.document), input.ids),
    })),
  releaseOpacityMask: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: releaseOpacityMask(normalizeDocument(input.document), input.ids),
    })),
  setOpacityMaskOptions: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        id: z.string().max(200),
        clip: z.boolean().optional(),
        invert: z.boolean().optional(),
        linked: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      document: setOpacityMaskOptions(
        normalizeDocument(input.document),
        input.id,
        omitUndefined({
          clip: input.clip,
          invert: input.invert,
          linked: input.linked,
        }),
      ),
    })),
  setTransparency: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
        opacity: z.number().min(0).max(1).optional(),
        blendMode: z.enum(BLEND_MODES as [string, ...string[]]).optional(),
        isolateBlending: z.boolean().optional(),
        knockoutGroup: z.boolean().optional(),
        knockout: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => ({
      document: setTransparency(
        normalizeDocument(input.document),
        input.ids,
        omitUndefined({
          opacity: input.opacity,
          blendMode: input.blendMode as never,
          isolateBlending: input.isolateBlending,
          knockoutGroup: input.knockoutGroup,
          knockout: input.knockout,
        }),
      ),
    })),
  expandAppearance: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(512),
      }),
    )
    .mutation(async ({ input }) => ({
      document: expandAppearance(normalizeDocument(input.document), input.ids),
    })),
  flattenTransparency: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        preset: z.enum(['high', 'medium', 'low']).default('high'),
      }),
    )
    .mutation(async ({ input }) => ({
      document: flattenTransparency(normalizeDocument(input.document), input.preset),
    })),
  ...illustratorEffectsProcedures,
  ...illustratorFormatsProcedures,
  ...illustratorAutomationProcedures,
  ...illustratorWebProcedures,
  ...illustratorStructureProcedures,
  ...illustratorSelectionProcedures,
  ...illustratorLifecycleProcedures,
  ...illustratorShapeProcedures,
  ...illustratorDrawingProcedures,
  ...illustratorLivePaintProcedures,
  ...illustratorPathOperationsProcedures,
  ...illustratorAppearanceProcedures,
  ...illustratorColourProcedures,
  ...illustratorGradientProcedures,
  ...illustratorStrokeProcedures,
  ...illustratorPatternProcedures,
  ...illustratorTypeProcedures,
  ...illustratorTransformProcedures,
  ...illustratorViewProcedures,
  ...illustratorPreferencesProcedures,
  ...illustratorPrintProcedures,
  ...illustratorAccessibilityProcedures,
  ...illustratorI18nProcedures,
  ...illustratorFormatFidelityProcedures,
  ...illustratorCoreProcedures,
  ...illustratorVerificationProcedures,
  ...illustratorPrintProcedures,
  ...illustratorWebDepthProcedures,
});
