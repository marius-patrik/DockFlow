import { alignCatalogue } from '@dockflow/client/lib/illustrator/align-catalogue';
import { alignObjects } from '@dockflow/client/lib/illustrator/align-objects';
import { applyDialogTransform } from '@dockflow/client/lib/illustrator/apply-dialog-transform';
import { applyTransformEach } from '@dockflow/client/lib/illustrator/apply-transform-each';
import { distributeObjects } from '@dockflow/client/lib/illustrator/distribute-objects';
import { editBlendSpine } from '@dockflow/client/lib/illustrator/edit-blend-spine';
import { freeDistort } from '@dockflow/client/lib/illustrator/free-distort';
import {
  nodeBounds,
  normalizeDocument,
  type VectorDocument,
} from '@dockflow/client/lib/illustrator/model';
import { parseUnitExpression } from '@dockflow/client/lib/illustrator/parse-unit-expression';
import { puppetPinOrder } from '@dockflow/client/lib/illustrator/puppet-pin-order';
import { recordTransform } from '@dockflow/client/lib/illustrator/record-transform';
import { repeatHandleDrag } from '@dockflow/client/lib/illustrator/repeat-handle-drag';
import { repeatHandles } from '@dockflow/client/lib/illustrator/repeat-handles';
import { snapToPixelGrid } from '@dockflow/client/lib/illustrator/snap-to-pixel-grid';
import { transformAgain } from '@dockflow/client/lib/illustrator/transform-again';
import { transformEachPreview } from '@dockflow/client/lib/illustrator/transform-each-preview';
import { transformFillsOnly } from '@dockflow/client/lib/illustrator/transform-fills-only';
import { transformSnapHints } from '@dockflow/client/lib/illustrator/transform-snap-hints';
import type {
  DialogTransform,
  ReferencePoint,
} from '@dockflow/client/lib/illustrator/transform-system';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/** Illustrator slice-26 procedures (parity §14 Transforms), auto-MCP. */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);
const num = z.number().finite();
const vec = z.object({ x: num, y: num });
const dialogSpec = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('move'), dx: num, dy: num }),
  z.object({ kind: z.literal('rotate'), angle: num }),
  z.object({
    kind: z.literal('reflect'),
    axis: z.enum(['horizontal', 'vertical', 'angle']),
    angle: num.optional(),
  }),
  z.object({ kind: z.literal('scale'), scaleX: num, scaleY: num }),
  z.object({ kind: z.literal('shear'), angle: num, axis: z.enum(['horizontal', 'vertical']) }),
]);

export const illustratorTransformProcedures = {
  transformOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(500),
        mode: z.enum(['dialog', 'each', 'each-preview', 'fills-only', 'free-distort']),
        spec: dialogSpec.optional(),
        pivot: vec.optional(),
        referencePoint: z.number().int().min(0).max(8).optional(),
        copy: z.boolean().optional(),
        scaleStrokes: z.boolean().optional(),
        each: z
          .object({
            dx: num.optional(),
            dy: num.optional(),
            scaleX: num.optional(),
            scaleY: num.optional(),
            rotate: num.optional(),
            reflectX: z.boolean().optional(),
            reflectY: z.boolean().optional(),
            random: z.boolean().optional(),
            seed: num.optional(),
          })
          .optional(),
        quad: z.array(vec).length(4).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      switch (input.mode) {
        case 'dialog': {
          const result = applyDialogTransform(
            document,
            input.nodeIds,
            (input.spec ?? { kind: 'move', dx: 0, dy: 0 }) as DialogTransform,
            {
              pivot: input.pivot,
              referencePoint: input.referencePoint as ReferencePoint | undefined,
              copy: input.copy,
              scaleStrokes: input.scaleStrokes,
            },
          );
          return { document: result.document, nodeIds: result.nodeIds, bounds: [] };
        }
        case 'each': {
          const result = applyTransformEach(document, input.nodeIds, {
            ...input.each,
            copy: input.copy,
          });
          return { document: result.document, nodeIds: result.nodeIds, bounds: [] };
        }
        case 'each-preview': {
          const preview = transformEachPreview(document, input.nodeIds, input.each ?? {});
          return { document, nodeIds: input.nodeIds, bounds: preview.bounds };
        }
        case 'fills-only':
          return {
            document: transformFillsOnly(
              document,
              input.nodeIds,
              (input.spec ?? { kind: 'rotate', angle: 0 }) as DialogTransform,
            ),
            nodeIds: input.nodeIds,
            bounds: [],
          };
        case 'free-distort': {
          const quad = input.quad as
            | [typeof vec._output, typeof vec._output, typeof vec._output, typeof vec._output]
            | undefined;
          return {
            document: quad ? freeDistort(document, input.nodeIds, quad) : document,
            nodeIds: input.nodeIds,
            bounds: [],
          };
        }
      }
    }),
  alignCatalogue: protectedProcedure
    .input(z.object({}).optional())
    .mutation(async () => alignCatalogue()),
  alignOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(500),
        mode: z.enum(['align', 'distribute', 'pixel-snap']),
        alignMode: z.enum(['left', 'centre-x', 'right', 'top', 'centre-y', 'bottom']).optional(),
        axis: z.enum(['horizontal', 'vertical']).optional(),
        by: z.enum(['centres', 'edges']).optional(),
        spacing: num.optional(),
        target: z.enum(['selection', 'key-object', 'artboard']).optional(),
        keyNodeId: id.optional(),
        artboardId: id.optional(),
        bounds: z.enum(['geometric', 'preview', 'glyph']).optional(),
        pixelGrid: z.boolean().optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const options = {
        target: input.target,
        keyNodeId: input.keyNodeId,
        artboardId: input.artboardId,
        bounds: input.bounds,
        pixelGrid: input.pixelGrid,
      };
      if (input.mode === 'align') {
        const result = alignObjects(document, input.nodeIds, input.alignMode ?? 'left', options);
        return { ...result, gap: null };
      }
      if (input.mode === 'distribute') {
        const result = distributeObjects(document, input.nodeIds, input.axis ?? 'horizontal', {
          ...options,
          by: input.by,
          spacing: input.spacing,
        });
        return { ...result, reference: null };
      }
      const result = snapToPixelGrid(document, input.nodeIds);
      return { ...result, reference: null, gap: null };
    }),
  transformHints: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        moving: z.object({ x: num, y: num, width: num, height: num }),
        excludeIds: z.array(id).max(500).default([]),
        threshold: num.min(0).max(100).default(4),
      }),
    )
    .mutation(async ({ input }) => ({
      hints: transformSnapHints(doc(input), input.moving, input.excludeIds, input.threshold),
    })),
  unitExpression: protectedProcedure
    .input(z.object({ expression: z.string().min(1).max(200), base: num.default(100) }))
    .mutation(async ({ input }) => ({
      value: parseUnitExpression(input.expression, input.base),
    })),
  transformContainer: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id,
        mode: z.enum([
          'spine-move',
          'spine-add',
          'spine-delete',
          'repeat-handles',
          'repeat-drag',
          'puppet-order',
        ]),
        index: z.number().int().min(0).max(10000).optional(),
        point: vec.optional(),
        handleId: z.string().max(50).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const node = document.nodes.find((n) => n.id === input.nodeId);
      let next = document;
      let handles: ReturnType<typeof repeatHandles> = [];
      let order: number[] = [];
      if (node?.kind === 'group' && node.blend && input.mode.startsWith('spine')) {
        const blend =
          input.mode === 'spine-move' && input.point
            ? editBlendSpine(node.blend, {
                kind: 'move-point',
                index: input.index ?? 0,
                to: input.point,
              })
            : input.mode === 'spine-add' && input.point
              ? editBlendSpine(node.blend, { kind: 'add-point', at: input.point })
              : editBlendSpine(node.blend, { kind: 'delete-point', index: input.index ?? 0 });
        next = {
          ...document,
          nodes: document.nodes.map((n) =>
            n.id === node.id && n.kind === 'group' ? { ...n, blend } : n,
          ),
        };
      }
      if (node?.kind === 'group' && node.repeat) {
        const bounds = nodeBounds(node);
        if (input.mode === 'repeat-handles') handles = repeatHandles(node.repeat, bounds);
        if (input.mode === 'repeat-drag' && input.point && input.handleId) {
          const repeat = {
            ...node.repeat,
            ...repeatHandleDrag(node.repeat, bounds, input.handleId, input.point),
          };
          next = {
            ...document,
            nodes: document.nodes.map((n) =>
              n.id === node.id && n.kind === 'group' ? { ...n, repeat } : n,
            ),
          };
          handles = repeatHandles(repeat, bounds);
        }
      }
      if (input.mode === 'puppet-order' && node) {
        const effect = node.appearance.effects?.find((e) => e.kind === 'puppet-warp');
        if (effect?.kind === 'puppet-warp') order = puppetPinOrder(effect.pins);
      }
      return { document: next, handles, order };
    }),
  transformAgain: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(500),
        spec: dialogSpec,
        copy: z.boolean().optional(),
        scaleStrokes: z.boolean().optional(),
        transformFills: z.boolean().optional(),
        pivot: vec.optional(),
        referencePoint: z.number().int().min(0).max(8).optional(),
        times: z.number().int().min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const last = recordTransform(input.spec as DialogTransform, {
        copy: input.copy,
        scaleStrokes: input.scaleStrokes,
        transformFills: input.transformFills,
        pivot: input.pivot,
        referencePoint: input.referencePoint as ReferencePoint | undefined,
      });
      return transformAgain(doc(input), input.nodeIds, last, input.times ?? 1);
    }),
};
