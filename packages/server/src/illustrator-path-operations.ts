import { applyPathfinderOptions } from '@dockflow/client/lib/illustrator/apply-pathfinder-options';
import { averageAnchors } from '@dockflow/client/lib/illustrator/average-anchors';
import { cloneAppearance } from '@dockflow/client/lib/illustrator/clone-appearance';
import { expandCompoundShape } from '@dockflow/client/lib/illustrator/expand-compound-shape';
import { expandGradientBands } from '@dockflow/client/lib/illustrator/expand-gradient-bands';
import { guidesFromNodes } from '@dockflow/client/lib/illustrator/guides-from-nodes';
import {
  flattenSubpath,
  newId,
  nodeBounds,
  nodeSubpaths,
  normalizeDocument,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/client/lib/illustrator/model';
import { nodesFromGuides } from '@dockflow/client/lib/illustrator/nodes-from-guides';
import { normalizePathfinderOptions } from '@dockflow/client/lib/illustrator/normalize-pathfinder-options';
import { normalizeSimplifyOptions } from '@dockflow/client/lib/illustrator/normalize-simplify-options';
import { normalizeSplitGridOptions } from '@dockflow/client/lib/illustrator/normalize-split-grid-options';
import { normalizeTrimMarkOptions } from '@dockflow/client/lib/illustrator/normalize-trim-mark-options';
import { pathDirection } from '@dockflow/client/lib/illustrator/path-direction';
import {
  type ClipperLike,
  pathfinder,
  type Ring,
} from '@dockflow/client/lib/illustrator/pathfinder';
import { releaseCompoundShape } from '@dockflow/client/lib/illustrator/release-compound-shape';
import { reverseSubpaths } from '@dockflow/client/lib/illustrator/reverse-subpaths';
import { simplifyWithOptions } from '@dockflow/client/lib/illustrator/simplify-with-options';
import { splitIntoGrid } from '@dockflow/client/lib/illustrator/split-into-grid';
import { trimMarkSubpaths } from '@dockflow/client/lib/illustrator/trim-mark-subpaths';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-19 procedures (parity §6 path operations):
 * Pathfinder options, live compound shapes, Simplify, Average/Reverse,
 * Split into Grid, path guides, trim marks and gradient expansion —
 * server-side over the shared pure engine + Clipper2, auto-projected
 * as MCP tools so agents get exactly the panel's operations.
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const ids = z.array(z.string().max(128)).min(1).max(512);
const optionsInput = z
  .object({
    precision: z.number().min(0).max(6).optional(),
    removeRedundantPoints: z.boolean().optional(),
    divideRemoveUnpainted: z.boolean().optional(),
    outlineRemoveUnpainted: z.boolean().optional(),
  })
  .optional();

let clipperPromise: Promise<ClipperLike> | null = null;
function loadClipper(): Promise<ClipperLike> {
  clipperPromise ??= import('clipper2-wasm/dist/es/clipper2z.js').then((m) =>
    (m.default as () => Promise<ClipperLike>)(),
  );
  return clipperPromise;
}

const ringsOf = (node: VectorNode): Ring[] =>
  nodeSubpaths(node)
    .filter((sp) => sp.closed)
    .map((sp) => flattenSubpath(sp).map((pt) => [pt.x, pt.y] as [number, number]));

const selectedNodes = (document: VectorDocument, nodeIds: string[]): VectorNode[] => {
  const nodes = document.nodes.filter((n) => nodeIds.includes(n.id));
  if (nodes.length === 0)
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'No matching objects' });
  return nodes;
};

const replaceNodes = (
  document: VectorDocument,
  removeIds: string[],
  nodes: VectorNode[],
): VectorDocument => ({
  ...document,
  nodes: [...document.nodes.filter((n) => !removeIds.includes(n.id)), ...nodes],
});

const compoundOp = z.enum(['unite', 'minusFront', 'minusBack', 'intersect', 'exclude']);

async function computeCompoundRings(
  operands: VectorNode[],
  op: z.infer<typeof compoundOp>,
  optionsInputValue: unknown,
): Promise<{ x: number; y: number }[][]> {
  const c = await loadClipper();
  const pieces = pathfinder(c, op, operands.map(ringsOf));
  const applied = applyPathfinderOptions(op, pieces, normalizePathfinderOptions(optionsInputValue));
  return applied.flatMap((piece) => piece.rings.map((ring) => ring.map(([x, y]) => ({ x, y }))));
}

export const illustratorPathOperationsProcedures = {
  /** Pathfinder options normalisation + application to supplied pieces. */
  pathfinderOptions: protectedProcedure
    .input(
      z.object({
        op: z.string().max(32).default('divide'),
        options: optionsInput,
        pieces: z
          .array(
            z.object({
              rings: z.array(z.array(z.tuple([z.number(), z.number()])).max(20000)).max(512),
              operand: z.number().int().min(0).max(1024),
            }),
          )
          .max(4096)
          .default([]),
        painted: z.array(z.boolean()).max(1024).default([]),
      }),
    )
    .mutation(async ({ input }) => {
      const options = normalizePathfinderOptions(input.options);
      return {
        options,
        pieces: applyPathfinderOptions(input.op, input.pieces, options, input.painted),
      };
    }),

  /**
   * Compound shape (Alt-click Pathfinder): create from selection,
   * change operation (recompute), expand to a plain path, or release
   * back to the editable operands.
   */
  compoundShape: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids,
        action: z.enum(['create', 'change-op', 'expand', 'release']),
        op: compoundOp.default('unite'),
        options: optionsInput,
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const selected = selectedNodes(document, input.ids);
      if (input.action === 'create') {
        if (selected.length < 2) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Compound shape needs two closed shapes',
          });
        }
        const rings = await computeCompoundRings(selected, input.op, input.options);
        const front = selected[selected.length - 1]!;
        const group: VectorNode = {
          kind: 'group',
          id: newId('group'),
          name: `Compound shape (${input.op})`,
          children: selected,
          compoundShape: { op: input.op, rings },
          appearance: cloneAppearance(front.appearance),
          visible: true,
          locked: false,
          layerId: front.layerId,
        };
        return { document: replaceNodes(document, input.ids, [group]), nodeIds: [group.id] };
      }
      const group = selected.find((n) => n.kind === 'group' && n.compoundShape);
      if (group?.kind !== 'group' || !group.compoundShape) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No compound shape selected' });
      }
      if (input.action === 'expand') {
        const rings = await computeCompoundRings(
          group.children,
          group.compoundShape.op,
          input.options,
        );
        const expanded = expandCompoundShape({
          ...group,
          compoundShape: { op: group.compoundShape.op, rings },
        });
        const nodes = expanded ? [expanded] : [];
        return {
          document: replaceNodes(document, [group.id], nodes),
          nodeIds: nodes.map((n) => n.id),
        };
      }
      if (input.action === 'release') {
        const nodes = releaseCompoundShape(group) ?? [];
        return {
          document: replaceNodes(document, [group.id], nodes),
          nodeIds: nodes.map((n) => n.id),
        };
      }
      const rings = await computeCompoundRings(group.children, input.op, input.options);
      const updated: VectorNode = {
        ...group,
        name: `Compound shape (${input.op})`,
        compoundShape: { op: input.op, rings },
      };
      return { document: replaceNodes(document, [group.id], [updated]), nodeIds: [group.id] };
    }),

  /** Simplify selected paths with curve precision / angle threshold / auto. */
  simplifyPath: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids,
        options: z
          .object({
            curvePrecision: z.number().min(0).max(100).optional(),
            angleThreshold: z.number().min(0).max(180).optional(),
            straightLines: z.boolean().optional(),
            auto: z.boolean().optional(),
          })
          .optional(),
        previewOnly: z.boolean().default(false),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const selected = selectedNodes(document, input.ids);
      const options = normalizeSimplifyOptions(input.options);
      let originalPoints = 0;
      let simplifiedPoints = 0;
      let precision = options.curvePrecision;
      const nodes = selected.map((node) => {
        const result = simplifyWithOptions(nodeSubpaths(node), options);
        originalPoints += result.originalPoints;
        simplifiedPoints += result.simplifiedPoints;
        precision = result.precision;
        return node.kind === 'path'
          ? { ...node, subpaths: result.subpaths }
          : {
              kind: 'path' as const,
              id: node.id,
              name: node.name,
              subpaths: result.subpaths,
              appearance: node.appearance,
              visible: node.visible,
              locked: node.locked,
              layerId: node.layerId,
            };
      });
      return {
        document: input.previewOnly ? document : replaceNodes(document, input.ids, nodes),
        nodeIds: nodes.map((n) => n.id),
        originalPoints,
        simplifiedPoints,
        precision,
      };
    }),

  /** Average anchors (H/V/both), reverse direction, direction readout. */
  averageReverse: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids,
        action: z.enum([
          'average-horizontal',
          'average-vertical',
          'average-both',
          'reverse',
          'direction',
        ]),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const selected = selectedNodes(document, input.ids);
      const directions = selected.map((node) => ({
        id: node.id,
        direction: pathDirection(nodeSubpaths(node)),
      }));
      if (input.action === 'direction') return { document, nodeIds: input.ids, directions };
      const axis =
        input.action === 'average-horizontal'
          ? 'horizontal'
          : input.action === 'average-vertical'
            ? 'vertical'
            : 'both';
      const nodes = selected.map((node) => {
        const subpaths =
          input.action === 'reverse'
            ? reverseSubpaths(nodeSubpaths(node))
            : averageAnchors(nodeSubpaths(node), axis);
        return node.kind === 'path'
          ? { ...node, subpaths }
          : {
              kind: 'path' as const,
              id: node.id,
              name: node.name,
              subpaths,
              appearance: node.appearance,
              visible: node.visible,
              locked: node.locked,
              layerId: node.layerId,
            };
      });
      return {
        document: replaceNodes(document, input.ids, nodes),
        nodeIds: nodes.map((n) => n.id),
        directions: nodes.map((node) => ({
          id: node.id,
          direction: pathDirection(nodeSubpaths(node)),
        })),
      };
    }),

  /** Split selected objects into a grid of rectangles (+ optional guides). */
  splitIntoGrid: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids,
        options: z
          .object({
            rows: z.number().int().min(1).max(100).optional(),
            columns: z.number().int().min(1).max(100).optional(),
            rowGutter: z.number().min(0).max(10000).optional(),
            columnGutter: z.number().min(0).max(10000).optional(),
            totalWidth: z.number().positive().max(100000).optional(),
            totalHeight: z.number().positive().max(100000).optional(),
            addGuides: z.boolean().optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const selected = selectedNodes(document, input.ids);
      const options = normalizeSplitGridOptions(input.options);
      const nodes: VectorNode[] = [];
      const guides = [...document.guides];
      for (const node of selected) {
        const result = splitIntoGrid(node, options);
        nodes.push(...result.nodes);
        guides.push(...result.guides);
      }
      return {
        document: { ...replaceNodes(document, input.ids, nodes), guides },
        nodeIds: nodes.map((n) => n.id),
      };
    }),

  /** Make Guides from selected paths / Release Guides back to paths. */
  pathGuides: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: ids.optional(),
        action: z.enum(['make', 'release']),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      if (input.action === 'make') {
        const selected = selectedNodes(document, input.ids ?? []);
        const guides = guidesFromNodes(selected);
        return {
          document: {
            ...replaceNodes(
              document,
              selected.map((n) => n.id),
              [],
            ),
            guides: [...document.guides, ...guides],
          },
          nodeIds: [] as string[],
          guideCount: guides.length,
        };
      }
      const fallback = document.nodes[0];
      const nodes = nodesFromGuides(
        document.guides,
        fallback?.appearance ?? { items: [], opacity: 1 },
      );
      return {
        document: { ...document, nodes: [...document.nodes, ...nodes], guides: [] },
        nodeIds: nodes.map((n) => n.id),
        guideCount: 0,
      };
    }),

  /** Trim/crop marks around the selection (or active artboard). */
  trimMarks: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: ids.optional(),
        around: z.enum(['selection', 'artboard']).default('selection'),
        options: z
          .object({
            offset: z.number().min(0).max(1000).optional(),
            length: z.number().min(0).max(1000).optional(),
          })
          .optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      let bounds: { x: number; y: number; width: number; height: number };
      if (input.around === 'artboard') {
        const board =
          document.artboards.find((a) => a.id === document.activeArtboardId) ??
          document.artboards[0];
        if (!board) throw new TRPCError({ code: 'BAD_REQUEST', message: 'No artboard' });
        bounds = board;
      } else {
        const selected = selectedNodes(document, input.ids ?? []);
        const all = selected.map((node) => nodeBounds(node));
        const x = Math.min(...all.map((b) => b.x));
        const y = Math.min(...all.map((b) => b.y));
        bounds = {
          x,
          y,
          width: Math.max(...all.map((b) => b.x + b.width)) - x,
          height: Math.max(...all.map((b) => b.y + b.height)) - y,
        };
      }
      const source = document.nodes.find((n) => input.ids?.includes(n.id));
      const node: VectorNode = {
        kind: 'path',
        id: newId('path'),
        name: 'Trim marks',
        subpaths: trimMarkSubpaths(bounds, normalizeTrimMarkOptions(input.options)),
        appearance: { items: [strokeItem(solidPaint('#000000'), 0.5)], opacity: 1 },
        visible: true,
        locked: false,
        layerId: source?.layerId ?? document.activeLayerId,
      };
      return {
        document: { ...document, nodes: [...document.nodes, node] },
        nodeIds: [node.id],
      };
    }),

  /** Expand a gradient fill to band/ring objects with solid fills. */
  expandGradient: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids,
        count: z.number().int().min(2).max(256).default(16),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const selected = selectedNodes(document, input.ids);
      const nodes: VectorNode[] = [];
      const expandedIds: string[] = [];
      for (const node of selected) {
        const bands = expandGradientBands(node, input.count);
        if (bands) {
          nodes.push(...bands);
          expandedIds.push(node.id);
        } else {
          nodes.push(node);
        }
      }
      if (expandedIds.length === 0) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No gradient fill selected' });
      }
      return {
        document: replaceNodes(document, input.ids, nodes),
        nodeIds: nodes.map((n) => n.id),
      };
    }),
};
