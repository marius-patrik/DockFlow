import { documentDefaultAppearance } from '@dockflow/plugin-vector/functions/illustrator/document-default-appearance';
import {
  addAnchorAtPoint,
  blobOutline,
  buildPenSubpath,
  continuePenPath,
  convertAnchorAtPoint,
  curvatureSubpath,
  type DrawingMode,
  defaultDrawingOptions,
  deleteAnchorAtPoint,
  editCurvaturePath,
  editPathWithPencil,
  erasePathSections,
  eraserStroke,
  findOpenEndpoint,
  insertWithDrawingMode,
  joinWithBrush,
  knifeCut,
  mergeBlob,
  normalizeDrawingOptions,
  pencilSubpath,
  smoothSubpaths,
} from '@dockflow/plugin-vector/functions/illustrator/drawing';
import { freeTransformNodes } from '@dockflow/plugin-vector/functions/illustrator/free-transform-nodes';
import {
  fillItem,
  newId,
  normalizeDocument,
  solidPaint,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { pathIntersections } from '@dockflow/plugin-vector/functions/illustrator/path-intersections';
import { pencilWidthPoints } from '@dockflow/plugin-vector/functions/illustrator/pencil-width-points';
import { smartGuidesComplete } from '@dockflow/plugin-vector/functions/illustrator/smart-guides-complete';
import { snapDrawingPointComplete } from '@dockflow/plugin-vector/functions/illustrator/snap-drawing-point-complete';
import { strokePreview } from '@dockflow/plugin-vector/functions/illustrator/stroke-preview';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-14 procedures (parity §3 drawing tools): Pen,
 * anchor-point tools, Curvature, Pencil, Smooth, Path Eraser, Join,
 * Knife, Blob Brush, Eraser, drawing modes and snap/guides —
 * server-side over the shared pure engine, auto-projected as MCP
 * tools so agents draw with exactly the human tool semantics.
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const vec = z.object({ x: z.number().min(-1e6).max(1e6), y: z.number().min(-1e6).max(1e6) });
const points = z.array(vec).min(1).max(20000);
const optionsInput = z
  .object({
    fidelity: z.number().optional(),
    smoothness: z.number().optional(),
    pencilFillNew: z.boolean().optional(),
    pencilKeepSelected: z.boolean().optional(),
    pencilEditSelected: z.boolean().optional(),
    pencilEditRange: z.number().optional(),
    smoothFidelity: z.number().optional(),
    smoothPrecision: z.number().optional(),
    brushSize: z.number().optional(),
    brushAngle: z.number().optional(),
    brushRoundness: z.number().optional(),
    pressureVariation: z.number().optional(),
    rubberBand: z.boolean().optional(),
    preciseCursor: z.boolean().optional(),
    constrainAngle: z.number().optional(),
    snapToPoint: z.boolean().optional(),
    snapToGlyph: z.boolean().optional(),
    snapToIntersection: z.boolean().optional(),
    snapToTangent: z.boolean().optional(),
    pencilPressureWidth: z.boolean().optional(),
    smartGuides: z.boolean().optional(),
  })
  .optional();
const modeInput = z.enum(['normal', 'behind', 'inside']).optional();
const samplesInput = z
  .array(
    z.object({
      pressure: z.number().optional(),
      tiltX: z.number().optional(),
      tiltY: z.number().optional(),
      rotation: z.number().optional(),
    }),
  )
  .max(20000)
  .optional();

function appearanceFor(doc: VectorDocument, fromNodeId: string | undefined, filled: boolean) {
  const source = fromNodeId ? doc.nodes.find((n) => n.id === fromNodeId) : undefined;
  if (source) return structuredClone(source.appearance);
  return filled
    ? documentDefaultAppearance(doc)
    : { items: [strokeItem(solidPaint('#1c1c1e'))], opacity: 1 };
}
function insert(
  doc: VectorDocument,
  node: VectorNode,
  mode: DrawingMode | undefined,
  containerId: string | undefined,
) {
  return insertWithDrawingMode(doc, node, mode ?? 'normal', containerId ?? null);
}
function replaceNode(doc: VectorDocument, nodeId: string, next: VectorNode | VectorNode[]) {
  const at = doc.nodes.findIndex((n) => n.id === nodeId);
  if (at < 0) throw new Error('node not found');
  const nodes = [...doc.nodes];
  nodes.splice(at, 1, ...(Array.isArray(next) ? next : [next]));
  return { ...doc, nodes };
}
function findNode(doc: VectorDocument, nodeId: string): VectorNode {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node) throw new Error('node not found');
  return node;
}

export const illustratorDrawingProcedures = {
  /** Drawing tool options catalogue + defaults (fidelity, brush, snap…). */
  drawingOptions: protectedProcedure
    .input(z.object({ options: optionsInput }))
    .mutation(({ input }) => ({
      defaults: defaultDrawingOptions(),
      options: normalizeDrawingOptions(input.options ?? {}),
    })),
  /** Pen: create a path from click/drag anchors, or continue an endpoint. */
  penPath: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        anchors: z
          .array(
            z.object({
              point: vec,
              handle: vec.optional(),
              breakHandles: z.boolean().optional(),
            }),
          )
          .min(1)
          .max(5000),
        closed: z.boolean().optional(),
        continueFrom: z
          .object({
            nodeId: z.string().max(200),
            subpathIndex: z.number().int().min(0).max(1000),
            atStart: z.boolean(),
          })
          .optional(),
        appearanceFromNodeId: z.string().max(200).optional(),
        mode: modeInput,
        containerId: z.string().max(200).optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      if (input.continueFrom) {
        const node = findNode(doc, input.continueFrom.nodeId);
        const next = continuePenPath(
          node,
          input.continueFrom.subpathIndex,
          input.continueFrom.atStart,
          input.anchors,
        );
        return { document: replaceNode(doc, node.id, next), nodeId: node.id };
      }
      const node: VectorNode = {
        kind: 'path',
        id: newId(),
        name: 'Path',
        subpaths: [buildPenSubpath(input.anchors, input.closed ?? false)],
        appearance: appearanceFor(doc, input.appearanceFromNodeId, false),
        visible: true,
        locked: false,
      };
      const placed = insert(doc, node, input.mode, input.containerId);
      return { document: placed.document, nodeId: placed.nodeId };
    }),
  /** Add/Delete/Convert anchor point at a canvas point. */
  anchorPoint: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        action: z.enum(['add', 'delete', 'convert']),
        point: vec,
        dragTo: vec.optional(),
        tolerance: z.number().min(0).max(1000).optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const node = findNode(doc, input.nodeId);
      const tolerance = input.tolerance ?? 12;
      const next =
        input.action === 'add'
          ? addAnchorAtPoint(node, input.point, tolerance)
          : input.action === 'delete'
            ? deleteAnchorAtPoint(node, input.point, tolerance)
            : convertAnchorAtPoint(node, input.point, input.dragTo, tolerance);
      if (!next) throw new Error('no anchor or segment within tolerance');
      return { document: replaceNode(doc, node.id, next), nodeId: node.id };
    }),
  /** Curvature: create through points, or edit an existing path. */
  curvaturePath: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        points: points.optional(),
        cornerIndices: z.array(z.number().int().min(0).max(5000)).max(5000).optional(),
        closed: z.boolean().optional(),
        edit: z
          .object({
            nodeId: z.string().max(200),
            subpathIndex: z.number().int().min(0).max(1000),
            action: z.enum(['move', 'add', 'remove', 'corner']),
            anchorIndex: z.number().int().min(0).max(5000).optional(),
            point: vec.optional(),
          })
          .optional(),
        appearanceFromNodeId: z.string().max(200).optional(),
        mode: modeInput,
        containerId: z.string().max(200).optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      if (input.edit) {
        const node = findNode(doc, input.edit.nodeId);
        const next = editCurvaturePath(node, input.edit.subpathIndex, {
          action: input.edit.action,
          anchorIndex: input.edit.anchorIndex ?? 0,
          to: input.edit.point ?? { x: 0, y: 0 },
          point: input.edit.point ?? { x: 0, y: 0 },
        } as never);
        if (!next) throw new Error('curvature edit not applicable');
        return { document: replaceNode(doc, node.id, next), nodeId: node.id };
      }
      if (!input.points || input.points.length < 2) throw new Error('points required');
      const node: VectorNode = {
        kind: 'path',
        id: newId(),
        name: 'Curvature path',
        subpaths: [
          curvatureSubpath(input.points, input.cornerIndices ?? [], input.closed ?? false),
        ],
        appearance: appearanceFor(doc, input.appearanceFromNodeId, false),
        visible: true,
        locked: false,
      };
      const placed = insert(doc, node, input.mode, input.containerId);
      return { document: placed.document, nodeId: placed.nodeId };
    }),
  /** Pencil: freehand path, or edit the selected path within range. */
  pencilPath: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        points,
        options: optionsInput,
        pressures: z.array(z.number().min(0).max(1)).max(20000).optional(),
        baseWidth: z.number().min(0.1).max(1000).optional(),
        editNodeId: z.string().max(200).optional(),
        appearanceFromNodeId: z.string().max(200).optional(),
        mode: modeInput,
        containerId: z.string().max(200).optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const options = normalizeDrawingOptions(input.options ?? {});
      if (input.editNodeId && options.pencilEditSelected) {
        const node = findNode(doc, input.editNodeId);
        const edited = editPathWithPencil(node, input.points, options.pencilEditRange);
        if (edited)
          return { document: replaceNode(doc, node.id, edited), nodeId: node.id, edited: true };
      }
      const { subpath, closed } = pencilSubpath(input.points, options);
      const appearance = appearanceFor(
        doc,
        input.appearanceFromNodeId,
        closed || options.pencilFillNew,
      );
      // Stylus pressure width: variable-width profile on the stroke.
      if (options.pencilPressureWidth && input.pressures?.length) {
        const baseWidth = input.baseWidth ?? 2;
        const widthPoints = pencilWidthPoints(
          input.points,
          input.pressures,
          baseWidth,
          Math.max(options.pressureVariation, 60),
        );
        appearance.items = appearance.items.map((item) =>
          item.kind === 'stroke' && item.stroke
            ? { ...item, stroke: { ...item.stroke, widthPoints, pressureSamples: input.pressures } }
            : item,
        );
      }
      const node: VectorNode = {
        kind: 'path',
        id: newId(),
        name: 'Pencil path',
        subpaths: [subpath],
        appearance,
        visible: true,
        locked: false,
      };
      const placed = insert(doc, node, input.mode, input.containerId);
      return { document: placed.document, nodeId: placed.nodeId, edited: false };
    }),
  /** Smooth tool over a node's subpaths. */
  smoothPath: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        stroke: points,
        options: optionsInput,
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const options = normalizeDrawingOptions(input.options ?? {});
      const node = findNode(doc, input.nodeId);
      if (node.kind !== 'path') throw new Error('smooth needs a path');
      const next: VectorNode = {
        ...node,
        subpaths: smoothSubpaths(node.subpaths, input.stroke, options.brushSize / 2, options),
      };
      return { document: replaceNode(doc, node.id, next), nodeId: node.id };
    }),
  /** Path Eraser: erase brushed sections of a path. */
  pathEraser: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        stroke: points,
        options: optionsInput,
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const options = normalizeDrawingOptions(input.options ?? {});
      const node = findNode(doc, input.nodeId);
      const pieces = erasePathSections(node, input.stroke, options.brushSize / 2);
      return {
        document: replaceNode(doc, node.id, pieces),
        nodeIds: pieces.map((p) => p.id),
      };
    }),
  /** Join tool: brush over endpoints/gaps to join (and close). */
  joinTool: protectedProcedure
    .input(z.object({ document: documentInput, stroke: points, options: optionsInput }))
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const options = normalizeDrawingOptions(input.options ?? {});
      const result = joinWithBrush(doc, input.stroke, options.brushSize / 2);
      return { document: result.document, joinedIds: result.joinedIds };
    }),
  /** Knife: freehand or straight (Alt) cut through a node. */
  knifeTool: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        cut: points,
        straight: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const node = findNode(doc, input.nodeId);
      const pieces = knifeCut(node, input.cut, input.straight ?? false);
      return {
        document: replaceNode(doc, node.id, pieces),
        nodeIds: pieces.map((p) => p.id),
        cut: pieces.length > 1,
      };
    }),
  /** Blob Brush: filled nib sweep, merged into overlapping artwork. */
  blobBrush: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        points,
        options: optionsInput,
        samples: samplesInput,
        appearanceFromNodeId: z.string().max(200).optional(),
        mode: modeInput,
        containerId: z.string().max(200).optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const options = normalizeDrawingOptions(input.options ?? {});
      const appearance = appearanceFor(doc, input.appearanceFromNodeId, true);
      const blob: VectorNode = {
        kind: 'path',
        id: newId(),
        name: 'Blob brush',
        subpaths: [blobOutline(input.points, options, input.samples ?? [])],
        appearance: {
          ...appearance,
          items: appearance.items.some((i) => i.kind === 'fill')
            ? appearance.items
            : [fillItem(solidPaint('#1c1c1e')), ...appearance.items],
        },
        visible: true,
        locked: false,
        layerId: doc.activeLayerId,
      };
      if ((input.mode ?? 'normal') !== 'normal') {
        const placed = insert(doc, blob, input.mode, input.containerId);
        return { document: placed.document, nodeId: placed.nodeId, mergedInto: null };
      }
      const merged = mergeBlob(doc, blob);
      return {
        document: merged.document,
        nodeId: merged.mergedInto ?? blob.id,
        mergedInto: merged.mergedInto,
      };
    }),
  /** Eraser: erase artwork under the brush stroke. */
  eraserTool: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        points,
        options: optionsInput,
        samples: samplesInput,
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const options = normalizeDrawingOptions(input.options ?? {});
      return { document: eraserStroke(doc, input.points, options, input.samples ?? []) };
    }),
  /** Snap a drawing point + smart-guide hints + open-endpoint target. */
  drawingSnap: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        point: vec,
        options: optionsInput,
        tolerance: z.number().min(0).max(1000).optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const options = normalizeDrawingOptions(input.options ?? {});
      const tolerance = input.tolerance ?? 6;
      return {
        snap: snapDrawingPointComplete(doc, input.point, {
          tolerance,
          snapToPoint: options.snapToPoint,
          snapToGrid: doc.viewPrefs.snapToGrid,
          gridSpacing: doc.viewPrefs.gridSpacing,
          snapToPixel: doc.viewPrefs.snapToPixel,
          snapToGlyph: options.snapToGlyph,
          snapToIntersection: options.snapToIntersection,
          snapToTangent: options.snapToTangent,
        }),
        guides: options.smartGuides ? smartGuidesComplete(doc, input.point, tolerance) : [],
        intersections: pathIntersections(doc, input.point, tolerance),
        openEndpoint: findOpenEndpoint(doc, input.point, tolerance),
      };
    }),
  /** Exact in-progress stroke preview outline (final appearance). */
  strokePreview: protectedProcedure
    .input(
      z.object({
        kind: z.enum(['pencil', 'paintbrush', 'blob', 'eraser']),
        points,
        options: optionsInput,
        samples: samplesInput,
        baseWidth: z.number().min(0.1).max(1000).optional(),
      }),
    )
    .mutation(({ input }) => {
      const options = normalizeDrawingOptions(input.options ?? {});
      return strokePreview(
        input.kind,
        input.points,
        { ...options, baseWidth: input.baseWidth },
        input.samples ?? [],
      );
    }),
  /** Free Transform handle drag over the selection (scale/rotate/shear/distort). */
  freeTransform: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        ids: z.array(z.string().max(200)).min(1).max(1000),
        handle: z.enum([
          'nw',
          'n',
          'ne',
          'e',
          'se',
          's',
          'sw',
          'w',
          'rotate-nw',
          'rotate-ne',
          'rotate-se',
          'rotate-sw',
        ]),
        to: vec,
        shift: z.boolean().optional(),
        alt: z.boolean().optional(),
        ctrl: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const result = freeTransformNodes(doc, input.ids, input.handle, input.to, {
        shift: input.shift,
        alt: input.alt,
        ctrl: input.ctrl,
      });
      return { document: result.document, matrix: result.matrix, bounds: result.bounds };
    }),
};
