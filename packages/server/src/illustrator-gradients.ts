import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { addFreeformLine } from '@dockflow/plugin-vector/functions/illustrator/add-freeform-line';
import { addFreeformPoint } from '@dockflow/plugin-vector/functions/illustrator/add-freeform-point';
import { addGradientStop } from '@dockflow/plugin-vector/functions/illustrator/add-gradient-stop';
import { applyGradientDrag } from '@dockflow/plugin-vector/functions/illustrator/apply-gradient-drag';
import { applyGradientToSelection } from '@dockflow/plugin-vector/functions/illustrator/apply-gradient-to-selection';
import { createGradientMesh } from '@dockflow/plugin-vector/functions/illustrator/create-gradient-mesh';
import { defaultFreeform } from '@dockflow/plugin-vector/functions/illustrator/default-freeform';
import { defaultGradientPaint } from '@dockflow/plugin-vector/functions/illustrator/default-gradient-paint';
import { deleteFreeformLine } from '@dockflow/plugin-vector/functions/illustrator/delete-freeform-line';
import { deleteFreeformPoint } from '@dockflow/plugin-vector/functions/illustrator/delete-freeform-point';
import { expandMesh } from '@dockflow/plugin-vector/functions/illustrator/expand-mesh';
import { gradientAnnotator } from '@dockflow/plugin-vector/functions/illustrator/gradient-annotator';
import { meshPointOp } from '@dockflow/plugin-vector/functions/illustrator/mesh-point-op';
import {
  type GradientPaint,
  nodeBounds,
  normalizeDocument,
  normalizePaint,
  type VectorDocument,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { moveGradientStop } from '@dockflow/plugin-vector/functions/illustrator/move-gradient-stop';
import { releaseMesh } from '@dockflow/plugin-vector/functions/illustrator/release-mesh';
import { removeGradientStop } from '@dockflow/plugin-vector/functions/illustrator/remove-gradient-stop';
import { reverseGradient } from '@dockflow/plugin-vector/functions/illustrator/reverse-gradient';
import { sampleGradientAt } from '@dockflow/plugin-vector/functions/illustrator/sample-gradient-at';
import { setGradientOnNode } from '@dockflow/plugin-vector/functions/illustrator/set-gradient-on-node';
import { setGradientStop } from '@dockflow/plugin-vector/functions/illustrator/set-gradient-stop';
import { setGradientVector } from '@dockflow/plugin-vector/functions/illustrator/set-gradient-vector';
import { updateFreeformPoint } from '@dockflow/plugin-vector/functions/illustrator/update-freeform-point';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/** Illustrator slice-22 procedures (parity §8 gradients): stops/
 * midpoints, annotator vector, freeform points/lines, mesh,
 * sampling, apply — server-side over the shared pure engine,
 * auto-projected as MCP tools. */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const doc = (input: { document: unknown }): VectorDocument => normalizeDocument(input.document);
const id = z.string().min(1).max(200);
const num = z.number().finite();
const paintInput = jsonObjectWithinBytes(1024 * 1024).optional();

function paintOf(
  input: { paint?: unknown },
  document: VectorDocument,
  nodeId?: string,
): GradientPaint {
  if (input.paint) {
    const paint = normalizePaint(input.paint);
    if (paint.type === 'gradient') return paint;
  }
  if (nodeId) {
    const node = document.nodes.find((n) => n.id === nodeId);
    const item = node?.appearance.items.find((i) => i.paint.type === 'gradient');
    if (item?.paint.type === 'gradient') return item.paint;
  }
  return defaultGradientPaint();
}
function applyPaint(
  document: VectorDocument,
  nodeId: string | undefined,
  itemId: string | undefined,
  paint: GradientPaint,
): VectorDocument {
  return nodeId ? setGradientOnNode(document, nodeId, itemId ?? null, paint) : document;
}

export const illustratorGradientProcedures = {
  /** Stop/vector/focal/dither/stroke-mode/type operations. */
  gradientOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id.optional(),
        itemId: id.optional(),
        paint: paintInput,
        op: z.enum([
          'add-stop',
          'remove-stop',
          'move-stop',
          'set-stop',
          'reverse',
          'set-vector',
          'drag',
          'set-focal',
          'set-type',
          'set-dither',
          'set-stroke-mode',
          'annotator',
        ]),
        index: z.number().int().min(0).max(63).optional(),
        offset: num.min(0).max(1).optional(),
        color: z.string().max(64).optional(),
        opacity: num.min(0).max(1).optional(),
        midpoint: num.min(0.01).max(0.99).optional(),
        swatchId: id.nullable().optional(),
        tint: num.min(0).max(100).optional(),
        vector: z.object({ x1: num, y1: num, x2: num, y2: num }).optional(),
        from: z.object({ x: num, y: num }).optional(),
        to: z.object({ x: num, y: num }).optional(),
        focal: z
          .object({ x: num.min(0).max(1), y: num.min(0).max(1) })
          .nullable()
          .optional(),
        gradientType: z.enum(['linear', 'radial', 'freeform', 'mesh']).optional(),
        angle: num.optional(),
        aspectRatio: num.min(0.05).max(10).optional(),
        dither: z.boolean().optional(),
        strokeMode: z.enum(['within', 'along', 'across']).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      let paint = paintOf(input, document, input.nodeId);
      const node = input.nodeId ? document.nodes.find((n) => n.id === input.nodeId) : undefined;
      const bounds = node ? nodeBounds(node) : { x: 0, y: 0, width: 100, height: 100 };
      switch (input.op) {
        case 'add-stop':
          paint = addGradientStop(paint, input.offset ?? 0.5, document.swatches);
          break;
        case 'remove-stop':
          paint = removeGradientStop(paint, input.index ?? 0);
          break;
        case 'move-stop':
          paint = moveGradientStop(paint, input.index ?? 0, input.offset ?? 0.5);
          break;
        case 'set-stop':
          paint = setGradientStop(paint, input.index ?? 0, {
            ...(input.color ? { color: input.color } : {}),
            ...(input.opacity !== undefined ? { opacity: input.opacity } : {}),
            ...(input.offset !== undefined ? { offset: input.offset } : {}),
            ...(input.midpoint !== undefined ? { midpoint: input.midpoint } : {}),
            ...(input.swatchId !== undefined ? { swatchId: input.swatchId ?? undefined } : {}),
            ...(input.tint !== undefined ? { tint: input.tint } : {}),
          });
          break;
        case 'reverse':
          paint = reverseGradient(paint);
          break;
        case 'set-vector':
          if (!input.vector)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'vector is required' });
          paint = setGradientVector(paint, input.vector);
          break;
        case 'drag':
          if (!input.from || !input.to)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'from/to are required' });
          paint = applyGradientDrag(paint, input.from, input.to, bounds);
          break;
        case 'set-focal':
          paint = { ...paint, focal: input.focal ?? undefined };
          break;
        case 'set-type': {
          const type = input.gradientType ?? 'linear';
          paint = { ...paint, gradientType: type };
          if (type === 'freeform') paint = { ...paint, freeform: defaultFreeform(paint) };
          if (type === 'mesh' && !paint.mesh) paint = createGradientMesh(paint);
          break;
        }
        case 'set-dither':
          paint = { ...paint, dither: input.dither ? true : undefined };
          break;
        case 'set-stroke-mode':
          paint = { ...paint, strokeMode: input.strokeMode ?? 'within' };
          break;
        case 'annotator':
          break;
      }
      if (input.angle !== undefined) paint = { ...paint, angle: input.angle };
      if (input.aspectRatio !== undefined) paint = { ...paint, aspectRatio: input.aspectRatio };
      return {
        document: applyPaint(document, input.nodeId, input.itemId, paint),
        paint,
        annotator: gradientAnnotator(paint, bounds, document.swatches),
      };
    }),
  /** Freeform gradient points/lines/spread. */
  freeformOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id.optional(),
        itemId: id.optional(),
        paint: paintInput,
        op: z.enum([
          'add-point',
          'update-point',
          'delete-point',
          'add-line',
          'delete-line',
          'set-mode',
          'set-spread',
        ]),
        pointId: id.optional(),
        lineId: id.optional(),
        point: z
          .object({
            x: num.min(0).max(1).optional(),
            y: num.min(0).max(1).optional(),
            color: z.string().max(64).optional(),
            opacity: num.min(0).max(1).optional(),
            swatchId: id.optional(),
          })
          .optional(),
        stops: z
          .array(
            z.object({
              x: num.min(0).max(1).optional(),
              y: num.min(0).max(1).optional(),
              color: z.string().max(64).optional(),
              opacity: num.min(0).max(1).optional(),
              swatchId: id.optional(),
            }),
          )
          .max(64)
          .optional(),
        mode: z.enum(['points', 'lines']).optional(),
        spread: num.min(1).max(100).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      let paint = paintOf(input, document, input.nodeId);
      switch (input.op) {
        case 'add-point':
          paint = addFreeformPoint(paint, omitUndefined(input.point ?? {}));
          break;
        case 'update-point':
          if (!input.pointId)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'pointId is required' });
          paint = updateFreeformPoint(paint, input.pointId, omitUndefined(input.point ?? {}));
          break;
        case 'delete-point':
          if (!input.pointId)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'pointId is required' });
          paint = deleteFreeformPoint(paint, input.pointId);
          break;
        case 'add-line':
          paint = addFreeformLine(
            paint,
            (input.stops ?? []).map((stop) => omitUndefined(stop)),
          );
          break;
        case 'delete-line':
          if (!input.lineId)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'lineId is required' });
          paint = deleteFreeformLine(paint, input.lineId);
          break;
        case 'set-mode':
        case 'set-spread': {
          const ff = defaultFreeform(paint);
          paint = {
            ...paint,
            gradientType: 'freeform',
            freeform: { ...ff, mode: input.mode ?? ff.mode, spread: input.spread ?? ff.spread },
          };
          break;
        }
      }
      return { document: applyPaint(document, input.nodeId, input.itemId, paint), paint };
    }),
  /** Gradient mesh create/point/expand/release. */
  meshOp: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: id.optional(),
        itemId: id.optional(),
        paint: paintInput,
        op: z.enum([
          'create',
          'update-point',
          'add-row',
          'add-col',
          'delete-row',
          'delete-col',
          'expand',
          'release',
        ]),
        rows: z.number().int().min(1).max(32).optional(),
        cols: z.number().int().min(1).max(32).optional(),
        appearance: z.enum(['flat', 'to-center', 'to-edge']).optional(),
        highlight: num.min(0).max(100).optional(),
        pointId: id.optional(),
        point: z
          .object({
            x: num.min(0).max(1).optional(),
            y: num.min(0).max(1).optional(),
            color: z.string().max(64).optional(),
            opacity: num.min(0).max(1).optional(),
            swatchId: id.optional(),
            handleIn: z.object({ x: num, y: num }).optional(),
            handleOut: z.object({ x: num, y: num }).optional(),
          })
          .optional(),
        row: z.number().int().min(0).max(32).optional(),
        col: z.number().int().min(0).max(32).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      let paint = paintOf(input, document, input.nodeId);
      if (input.op === 'expand') {
        if (!input.nodeId)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'nodeId is required' });
        return { document: expandMesh(document, input.nodeId), paint };
      }
      switch (input.op) {
        case 'create':
          paint = createGradientMesh(
            paint,
            input.rows ?? 2,
            input.cols ?? 2,
            omitUndefined({ appearance: input.appearance, highlight: input.highlight }),
          );
          break;
        case 'update-point':
          if (!input.pointId)
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'pointId is required' });
          paint = meshPointOp(paint, {
            kind: 'update',
            pointId: input.pointId,
            patch: omitUndefined(input.point ?? {}),
          });
          break;
        case 'add-row':
          paint = meshPointOp(paint, { kind: 'add-row' });
          break;
        case 'add-col':
          paint = meshPointOp(paint, { kind: 'add-col' });
          break;
        case 'delete-row':
          paint = meshPointOp(paint, { kind: 'delete-row', row: input.row ?? 0 });
          break;
        case 'delete-col':
          paint = meshPointOp(paint, { kind: 'delete-col', col: input.col ?? 0 });
          break;
        case 'release':
          paint = releaseMesh(paint);
          break;
      }
      return { document: applyPaint(document, input.nodeId, input.itemId, paint), paint };
    }),
  /** Sample a gradient at bounds-normalised u/v. */
  gradientSample: protectedProcedure
    .input(
      z.object({
        document: documentInput.optional(),
        paint: paintInput,
        u: num.min(-1).max(2).default(0.5),
        v: num.min(-1).max(2).default(0.5),
        strokeU: num.min(0).max(1).optional(),
        strokeV: num.min(0).max(1).optional(),
      }),
    )
    .mutation(async ({ input }) => {
      const document = input.document ? doc({ document: input.document }) : null;
      const paint = paintOf(input, document ?? normalizeDocument(null));
      const bounds = { x: 0, y: 0, width: 100, height: 100 };
      const sampled = sampleGradientAt(
        paint,
        { x: input.u * 100, y: input.v * 100 },
        bounds,
        document?.swatches ?? [],
        { strokeU: input.strokeU, strokeV: input.strokeV },
      );
      return { paint, sampled };
    }),
  /** Apply a gradient paint to selected nodes' fill or stroke. */
  applyGradient: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeIds: z.array(id).max(512),
        paint: paintInput,
        target: z.enum(['fill', 'stroke']).default('fill'),
      }),
    )
    .mutation(async ({ input }) => {
      const document = doc(input);
      const paint = paintOf(input, document);
      return {
        document: applyGradientToSelection(document, input.nodeIds, paint, input.target),
        paint,
      };
    }),
};
