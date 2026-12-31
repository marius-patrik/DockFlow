import { applyShapeWidgetDrag } from '@dockflow/plugin-vector/functions/illustrator/apply-shape-widget-drag';
import { arrowAdjustShape } from '@dockflow/plugin-vector/functions/illustrator/arrow-adjust-shape';
import { constrainAngle } from '@dockflow/plugin-vector/functions/illustrator/constrain-angle';
import { createShapeNode } from '@dockflow/plugin-vector/functions/illustrator/create-shape-node';
import { cycleShapeCornerType } from '@dockflow/plugin-vector/functions/illustrator/cycle-shape-corner-type';
import { documentDefaultAppearance } from '@dockflow/plugin-vector/functions/illustrator/document-default-appearance';
import { dragShapeBounds } from '@dockflow/plugin-vector/functions/illustrator/drag-shape-bounds';
import { expandShape } from '@dockflow/plugin-vector/functions/illustrator/expand-shape';
import {
  newId,
  normalizeDocument,
  translateNode,
  type VectorDocument,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { shapeBounds } from '@dockflow/plugin-vector/functions/illustrator/shape-bounds';
import { shapeProperties } from '@dockflow/plugin-vector/functions/illustrator/shape-properties';
import { shapeSvgElement } from '@dockflow/plugin-vector/functions/illustrator/shape-svg-element';
import { shapeWidgets } from '@dockflow/plugin-vector/functions/illustrator/shape-widgets';
import type { ShapeNode, ShapeSpec } from '@dockflow/plugin-vector/functions/illustrator/shapes';
import { tildeDuplicateOffsets } from '@dockflow/plugin-vector/functions/illustrator/tilde-duplicate-offsets';
import { transformLiveShape } from '@dockflow/plugin-vector/functions/illustrator/transform-live-shape';
import { updateLiveShape } from '@dockflow/plugin-vector/functions/illustrator/update-live-shape';
import { z } from 'zod';
import { jsonObjectWithinBytes } from './json-object-within-bytes';
import { protectedProcedure } from './procedure';

/**
 * Illustrator slice-13 procedures (parity §3/§4 live shapes and
 * primitives): create from dialog/drag values, patch live parameters,
 * transform while staying live, expand to a regular path, and read
 * properties/bounds — server-side over the shared pure engine,
 * auto-projected as MCP tools.
 */
const documentInput = jsonObjectWithinBytes(16 * 1024 * 1024);
const specInput = z.object({
  kind: z.enum([
    'rectangle',
    'rounded-rectangle',
    'ellipse',
    'polygon',
    'star',
    'line',
    'arc',
    'spiral',
    'rectangular-grid',
    'polar-grid',
    'flare',
  ]),
  x: z.number().min(-1e6).max(1e6).optional(),
  y: z.number().min(-1e6).max(1e6).optional(),
  width: z.number().positive().max(1e6).optional(),
  height: z.number().positive().max(1e6).optional(),
  sides: z.number().int().min(3).max(1000).optional(),
  cornerRadius: z.number().min(0).max(1e5).optional(),
  cornerRadii: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  cornerTypes: z
    .tuple([
      z.enum(['round', 'inverted', 'chamfer']),
      z.enum(['round', 'inverted', 'chamfer']),
      z.enum(['round', 'inverted', 'chamfer']),
      z.enum(['round', 'inverted', 'chamfer']),
    ])
    .optional(),
  pieStart: z.number().optional(),
  pieEnd: z.number().optional(),
  starInnerRatio: z.number().min(0.01).max(0.99).optional(),
  rotation: z.number().optional(),
  length: z.number().positive().max(1e6).optional(),
  angle: z.number().optional(),
  filled: z.boolean().optional(),
  decay: z.number().min(1).max(99).optional(),
  segments: z.number().int().min(1).max(200).optional(),
  style: z.enum(['clockwise', 'counterclockwise']).optional(),
  rows: z.number().int().min(0).max(500).optional(),
  columns: z.number().int().min(0).max(500).optional(),
  skew: z.number().min(-100).max(100).optional(),
  useOutsideAsFrame: z.boolean().optional(),
  concentricDividers: z.number().int().min(0).max(200).optional(),
  radialDividers: z.number().int().min(0).max(360).optional(),
  haloRadius: z.number().positive().max(1e5).optional(),
  rings: z.number().int().min(0).max(50).optional(),
  rays: z.number().int().min(0).max(200).optional(),
});

function mapNode(
  nodes: VectorNode[],
  nodeId: string,
  fn: (node: VectorNode) => VectorNode,
): { nodes: VectorNode[]; found: boolean } {
  let found = false;
  const walk = (list: VectorNode[]): VectorNode[] =>
    list.map((node) => {
      if (node.id === nodeId) {
        found = true;
        return fn(node);
      }
      if (node.kind === 'group') return { ...node, children: walk(node.children) };
      return node;
    });
  return { nodes: walk(nodes), found };
}

function findShape(doc: VectorDocument, nodeId: string): ShapeNode {
  const walk = (list: VectorNode[]): ShapeNode | null => {
    for (const node of list) {
      if (node.id === nodeId && node.kind === 'shape') return node;
      if (node.kind === 'group') {
        const hit = walk(node.children);
        if (hit) return hit;
      }
    }
    return null;
  };
  const shape = walk(doc.nodes);
  if (!shape) throw new Error('live shape not found');
  return shape;
}

export const illustratorShapeProcedures = {
  /** Create a primitive/live shape; inherits the selected node's appearance. */
  createShape: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        spec: specInput,
        appearanceFromNodeId: z.string().max(200).optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const source = input.appearanceFromNodeId
        ? doc.nodes.find((n) => n.id === input.appearanceFromNodeId)
        : undefined;
      const node = createShapeNode(
        input.spec as ShapeSpec,
        structuredClone(source?.appearance ?? documentDefaultAppearance(doc)),
        newId,
      );
      const placed = { ...node, layerId: doc.activeLayerId };
      return { document: { ...doc, nodes: [...doc.nodes, placed] }, nodeId: node.id };
    }),
  /** Drag creation: Alt-from-centre, Shift constrain, tilde duplicates. */
  dragShape: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        spec: specInput,
        start: z.object({ x: z.number(), y: z.number() }),
        end: z.object({ x: z.number(), y: z.number() }),
        fromCentre: z.boolean().optional(),
        constrain: z.boolean().optional(),
        constrainAngleDegrees: z.number().optional(),
        duplicates: z.number().int().min(0).max(1000).optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const end =
        input.spec.kind === 'line' && input.constrain
          ? constrainAngle(input.start, input.end, input.constrainAngleDegrees ?? 0)
          : input.end;
      const bounds = dragShapeBounds(input.start, end, {
        fromCentre: input.fromCentre,
        constrain: input.constrain && input.spec.kind !== 'line',
      });
      const base = createShapeNode(
        { ...(input.spec as ShapeSpec), ...bounds },
        documentDefaultAppearance(doc),
        newId,
      );
      const nodes: VectorNode[] = [{ ...base, layerId: doc.activeLayerId }];
      for (const offset of tildeDuplicateOffsets(
        { x: end.x - input.start.x, y: end.y - input.start.y },
        input.duplicates ?? 0,
      )) {
        const copy = translateNode(structuredClone(base), offset.x, offset.y);
        nodes.push({ ...copy, id: newId(), layerId: doc.activeLayerId });
      }
      return {
        document: { ...doc, nodes: [...doc.nodes, ...nodes] },
        nodeIds: nodes.map((n) => n.id),
      };
    }),
  /** Arrow-key adjustment of a pending shape spec (sides/radius/rows…). */
  adjustShapeSpec: protectedProcedure
    .input(z.object({ spec: specInput, key: z.enum(['up', 'down', 'left', 'right']) }))
    .mutation(({ input }) => ({ spec: arrowAdjustShape(input.spec as ShapeSpec, input.key) })),
  /** Patch live parameters (corner widgets, pie, sides, rotation…). */
  updateShape: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        patch: z.object({
          sides: z.number().int().min(3).max(1000).optional(),
          cornerRadii: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
          cornerTypes: specInput.shape.cornerTypes,
          cornerRadiusLinked: z.boolean().optional(),
          pieStart: z.number().optional(),
          pieEnd: z.number().optional(),
          starInnerRatio: z.number().min(0.01).max(0.99).optional(),
          rotation: z.number().optional(),
          x: z.number().optional(),
          y: z.number().optional(),
          width: z.number().positive().optional(),
          height: z.number().positive().optional(),
        }),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      findShape(doc, input.nodeId);
      const { x, y, width, height, ...livePatch } = input.patch;
      const { nodes } = mapNode(doc.nodes, input.nodeId, (node) => {
        const shape = updateLiveShape(node as ShapeNode, livePatch);
        return {
          ...shape,
          x: x ?? shape.x,
          y: y ?? shape.y,
          width: width ?? shape.width,
          height: height ?? shape.height,
        };
      });
      return { document: { ...doc, nodes } };
    }),
  /** Move/scale/rotate/reflect while the shape stays live. */
  transformShape: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        scaleX: z.number().optional(),
        scaleY: z.number().optional(),
        rotate: z.number().optional(),
        reflectX: z.boolean().optional(),
        reflectY: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      findShape(doc, input.nodeId);
      const { nodes } = mapNode(doc.nodes, input.nodeId, (node) =>
        transformLiveShape(node as ShapeNode, input),
      );
      return { document: { ...doc, nodes } };
    }),
  /** Expand Shape to a regular path, preserving appearance. */
  expandShape: protectedProcedure
    .input(z.object({ document: documentInput, nodeId: z.string().max(200) }))
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      findShape(doc, input.nodeId);
      const { nodes } = mapNode(doc.nodes, input.nodeId, (node) => expandShape(node as ShapeNode));
      return { document: { ...doc, nodes } };
    }),
  /** Canvas Live Shape widgets for a shape (corner/pie/sides/star/line/transform). */
  shapeWidgets: protectedProcedure
    .input(z.object({ document: documentInput, nodeId: z.string().max(200) }))
    .query(({ input }) => {
      const doc = normalizeDocument(input.document);
      return { widgets: shapeWidgets(findShape(doc, input.nodeId)) };
    }),
  /** Drag a canvas widget (or click-cycle a corner type) server-side. */
  shapeWidgetDrag: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        widgetId: z.string().max(100),
        point: z.object({ x: z.number(), y: z.number() }),
        startPoint: z.object({ x: z.number(), y: z.number() }).optional(),
        alt: z.boolean().optional(),
        shift: z.boolean().optional(),
        cycleCornerType: z.boolean().optional(),
      }),
    )
    .mutation(({ input }) => {
      const doc = normalizeDocument(input.document);
      const shape = findShape(doc, input.nodeId);
      const widget = shapeWidgets(shape).find((w) => w.id === input.widgetId);
      if (!widget) throw new Error('shape widget not found');
      const next =
        input.cycleCornerType && widget.kind === 'corner'
          ? cycleShapeCornerType(shape, widget.index ?? 0)
          : applyShapeWidgetDrag(shape, widget, input.point, input.startPoint ?? widget.point, {
              alt: input.alt,
              shift: input.shift,
            });
      const { nodes } = mapNode(doc.nodes, input.nodeId, () => next);
      return { document: { ...doc, nodes }, widgets: shapeWidgets(next) };
    }),
  /** Live properties + geometric/preview bounds + exact SVG element. */
  shapeProperties: protectedProcedure
    .input(
      z.object({
        document: documentInput,
        nodeId: z.string().max(200),
        boundsMode: z.enum(['geometric', 'preview']).optional(),
        strokeWidth: z.number().min(0).optional(),
      }),
    )
    .query(({ input }) => {
      const doc = normalizeDocument(input.document);
      const shape = findShape(doc, input.nodeId);
      return {
        properties: shapeProperties(shape),
        bounds: shapeBounds(shape, input.boundsMode ?? 'geometric', input.strokeWidth ?? 0),
        svgElement: shapeSvgElement(shape),
      };
    }),
};
