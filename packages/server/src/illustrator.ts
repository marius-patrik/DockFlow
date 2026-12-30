import { illustratorDocuments } from '@dockflow/client/db/schema';
import { addAnchorPoints } from '@dockflow/client/lib/illustrator/add-anchor-points';
import { addUsedColorsToSwatches } from '@dockflow/client/lib/illustrator/add-used-colors-to-swatches';
import { alignNodes } from '@dockflow/client/lib/illustrator/align-nodes';
import { applyPathfinderOptions } from '@dockflow/client/lib/illustrator/apply-pathfinder-options';
import { averageAnchors } from '@dockflow/client/lib/illustrator/average-anchors';
import { changeCase } from '@dockflow/client/lib/illustrator/change-case';
import { cleanUpNodes } from '@dockflow/client/lib/illustrator/clean-up-nodes';
import { createOutlines } from '@dockflow/client/lib/illustrator/create-outlines';
import { defaultCharacterAttrs } from '@dockflow/client/lib/illustrator/default-character-attrs';
import { deleteUnusedSwatches } from '@dockflow/client/lib/illustrator/delete-unused-swatches';
import { distributeNodes } from '@dockflow/client/lib/illustrator/distribute-nodes';
import { findReplaceInDocument } from '@dockflow/client/lib/illustrator/find-replace-in-document';
import { fromClipperPaths } from '@dockflow/client/lib/illustrator/from-clipper-paths';
import { harmonyColors } from '@dockflow/client/lib/illustrator/harmony-colors';
import { joinNodes } from '@dockflow/client/lib/illustrator/join-nodes';
import { makeCompoundPath } from '@dockflow/client/lib/illustrator/make-compound-path';
import {
  nodeSubpaths,
  normalizeDocument,
  type Subpath,
  type VectorNode,
} from '@dockflow/client/lib/illustrator/model';
import { normalizePathfinderOptions } from '@dockflow/client/lib/illustrator/normalize-pathfinder-options';
import type { AlignMode } from '@dockflow/client/lib/illustrator/path-ops';
import { pathfinder, type Ring } from '@dockflow/client/lib/illustrator/pathfinder';
import { recolorDocument } from '@dockflow/client/lib/illustrator/recolor-document';
import { reflectMatrix } from '@dockflow/client/lib/illustrator/reflect-matrix';
import { releaseCompoundPath } from '@dockflow/client/lib/illustrator/release-compound-path';
import { remapDocumentColors } from '@dockflow/client/lib/illustrator/remap-document-colors';
import { reverseSubpaths } from '@dockflow/client/lib/illustrator/reverse-subpaths';
import { rotateMatrix } from '@dockflow/client/lib/illustrator/rotate-matrix';
import { selectionCentre } from '@dockflow/client/lib/illustrator/selection-centre';
import { simplifySubpaths } from '@dockflow/client/lib/illustrator/simplify-subpaths';
import { smartPunctuation } from '@dockflow/client/lib/illustrator/smart-punctuation';
import { exportSvg, importSvg } from '@dockflow/client/lib/illustrator/svg';
import { threadChain } from '@dockflow/client/lib/illustrator/thread-chain';
import { toClipperPaths } from '@dockflow/client/lib/illustrator/to-clipper-paths';
import { transformDocumentText } from '@dockflow/client/lib/illustrator/transform-document-text';
import { transformNode } from '@dockflow/client/lib/illustrator/transform-node';
import { usedColors } from '@dockflow/client/lib/illustrator/used-colors';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import { assertWriteBaseCurrent } from './assert-write-base-current';
import { decodeKeysetCursor } from './decode-keyset-cursor';
import { illustratorAccessibilityProcedures } from './illustrator-accessibility';
import { illustratorAppearanceProcedures } from './illustrator-appearance';
import { illustratorAutomationProcedures } from './illustrator-automation';
import { illustratorColourProcedures } from './illustrator-colour';
import { illustratorCoreProcedures } from './illustrator-core';
import { illustratorDrawingProcedures } from './illustrator-drawing';
import { illustratorEffectsProcedures } from './illustrator-effects';
import { illustratorFormatFidelityProcedures } from './illustrator-format-fidelity';
import { illustratorFormatsProcedures } from './illustrator-formats';
import { illustratorGradientProcedures } from './illustrator-gradients';
import { illustratorI18nProcedures } from './illustrator-i18n';
import { documentInput, nameInput, ringsInput } from './illustrator-inputs';
import { illustratorKeysetPage } from './illustrator-keyset-page';
import { illustratorLifecycleProcedures } from './illustrator-lifecycle';
import { illustratorLivePaintProcedures } from './illustrator-live-paint';
import { illustratorObjectProcedures } from './illustrator-object-procedures';
import { illustratorPathOperationsProcedures } from './illustrator-path-operations';
import { illustratorPatternProcedures } from './illustrator-patterns';
import { illustratorPreferencesProcedures } from './illustrator-preferences';
import { illustratorPrintProcedures } from './illustrator-print';
import { illustratorSelectionProcedures } from './illustrator-selection';
import { illustratorShapeProcedures } from './illustrator-shapes';
import { illustratorStrokeProcedures } from './illustrator-stroke';
import { illustratorStructureProcedures } from './illustrator-structure';
import { illustratorTransformProcedures } from './illustrator-transforms';
import { illustratorTypeProcedures } from './illustrator-type';
import { illustratorVerificationProcedures } from './illustrator-verification';
import { illustratorViewProcedures } from './illustrator-view';
import { illustratorWebProcedures } from './illustrator-web';
import { illustratorWebDepthProcedures } from './illustrator-web-depth';
import { layoutTextNode } from './layout-text-node';
import { listFonts } from './list-fonts';
import { listGlyphs } from './list-glyphs';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';
import { shapeTextSimple } from './shape-text-simple';
import { syncNodeIdentity } from './sync-node-identity';
import { trashNodeIdentity } from './trash-node-identity';
import { trashedNodeSourceIds } from './trashed-node-source-ids';

/**
 * Illustrator editor server (.agents/notes/plans/illustrator-editor.md): document
 * persistence, Clipper2 WASM booleans/offset, HarfBuzz WASM text shaping,
 * SVG import/export. Every procedure is auto-exposed as an MCP tool
 * (dockflow_illustrator_*) by the MCP registry introspection.
 */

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
      // Documents carry their full JSON, so the page cap is 100.
      const limit = input?.limit ?? 50;
      const cursor = input?.cursor ? decodeKeysetCursor(input.cursor) : null;
      const cursorId = cursor ? Number(cursor.id) : null;
      if (cursor && (!Number.isInteger(cursorId) || (cursorId as number) < 1)) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
      }
      const db = requireDb();
      const rows = await db
        .select()
        .from(illustratorDocuments)
        .where(
          and(
            eq(illustratorDocuments.userId, ctx.session.user.id),
            cursor
              ? or(
                  lt(illustratorDocuments.updatedAt, new Date(cursor.createdAt)),
                  and(
                    eq(illustratorDocuments.updatedAt, new Date(cursor.createdAt)),
                    lt(illustratorDocuments.id, cursorId as number),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(desc(illustratorDocuments.updatedAt), desc(illustratorDocuments.id))
        .limit(limit + 1);
      const trashed = await trashedNodeSourceIds(db, {
        ownerId: ctx.session.user.id,
        kind: 'vector',
        sourceIds: rows.map((row) => row.id),
      });
      const page = illustratorKeysetPage(rows, limit, trashed);
      return { items: page.items.map(toClient), nextCursor: page.nextCursor };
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
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'vector',
        sourceId: row!.id,
        name: row!.name,
      });
      return toClient(row!);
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
      await syncNodeIdentity(db, {
        ownerId: ctx.session.user.id,
        kind: 'vector',
        sourceId: row.id,
        name: row.name,
      });
      return toClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select({ id: illustratorDocuments.id, name: illustratorDocuments.name })
        .from(illustratorDocuments)
        .where(
          and(
            eq(illustratorDocuments.id, input.id),
            eq(illustratorDocuments.userId, ctx.session.user.id),
          ),
        )
        .limit(1);
      if (row) {
        // Delete = trash (database.md §11); purge hard-deletes.
        await trashNodeIdentity(db, {
          ownerId: ctx.session.user.id,
          kind: 'vector',
          sourceId: row.id,
          name: row.name,
        });
      }
      return { deleted: true, trashed: row !== undefined };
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
  ...illustratorObjectProcedures,
  ...illustratorEffectsProcedures,
  ...illustratorFormatsProcedures,
  ...illustratorAutomationProcedures,
  ...illustratorWebProcedures,
  ...illustratorWebDepthProcedures,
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
});
