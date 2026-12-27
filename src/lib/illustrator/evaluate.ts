import { colorToRgba01, paintBaseColor } from './appearance';
import { expandStrokeItem } from './brushes';
import {
  type Appearance,
  flattenSubpath,
  newId,
  nodeSubpaths,
  solidPaint,
  type Subpath,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import { symbolBounds } from './symbols';

/**
 * Document evaluation (parity §11/§12/§16): flatten groups, symbol
 * instances, brush strokes and width profiles into renderable
 * path/shape/text nodes, carrying clipping polygons and opacity-mask
 * shapes alongside. The renderer, SVG export and Expand Appearance
 * all consume this one evaluated form, so they cannot diverge.
 */

export interface MaskShape {
  points: Vec[];
  /** 0..1 luminance of the mask artwork fill. */
  luminance: number;
  opacity: number;
}

export interface EvaluatedNode {
  node: Exclude<VectorNode, { kind: 'group' } | { kind: 'symbol' }>;
  /** Clipping polygons (even-odd); absent = unclipped. */
  clipPolygons?: Vec[][];
  maskShapes?: MaskShape[];
  maskInvert?: boolean;
  maskClip?: boolean;
}

interface Context {
  opacity: number;
  clipPolygons?: Vec[][];
  maskShapes?: MaskShape[];
  maskInvert?: boolean;
  maskClip?: boolean;
}

const mapSubpaths = (subpaths: Subpath[], map: (p: Vec) => Vec): Subpath[] =>
  subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
      smooth: a.smooth,
    })),
  }));

function luminanceOf(node: VectorNode, doc: VectorDocument): number {
  const fill = node.appearance.items.find((i) => i.kind === 'fill' && i.visible);
  const color = fill ? paintBaseColor(fill.paint, doc.swatches) : null;
  if (!color) return 1;
  const rgba = colorToRgba01(color);
  return 0.2126 * rgba.r + 0.7152 * rgba.g + 0.0722 * rgba.b;
}

function maskShapesOf(nodes: VectorNode[], doc: VectorDocument): MaskShape[] {
  const shapes: MaskShape[] = [];
  for (const evaluated of evaluateNodes(doc, nodes, { opacity: 1 })) {
    const luminance = luminanceOf(evaluated.node, doc);
    for (const sp of nodeSubpaths(evaluated.node)) {
      if (!sp.closed) continue;
      shapes.push({
        points: flattenSubpath(sp),
        luminance,
        opacity: evaluated.node.appearance.opacity,
      });
    }
  }
  return shapes;
}

function withContext(
  doc: VectorDocument,
  node: Exclude<VectorNode, { kind: 'group' } | { kind: 'symbol' }>,
  ctx: Context,
): EvaluatedNode[] {
  // Brush/width strokes expand to filled paths in stack order.
  const expanded: EvaluatedNode[] = [];
  const plainItems = node.appearance.items.filter((item) => {
    if (!item.visible) return false;
    const brushNodes = expandStrokeItem(doc, node, item);
    if (brushNodes) {
      for (const brushNode of brushNodes) {
        if (brushNode.kind === 'group' || brushNode.kind === 'symbol') continue;
        expanded.push({
          node: {
            ...brushNode,
            appearance: {
              ...brushNode.appearance,
              opacity: brushNode.appearance.opacity * node.appearance.opacity * ctx.opacity,
            },
          },
          clipPolygons: ctx.clipPolygons,
          maskShapes: ctx.maskShapes,
          maskInvert: ctx.maskInvert,
          maskClip: ctx.maskClip,
        });
      }
      return false;
    }
    return true;
  });
  const appearance: Appearance = {
    ...node.appearance,
    opacity: node.appearance.opacity * ctx.opacity,
    items: plainItems.map((item) =>
      node.appearance.blendMode && item.blendMode === 'normal'
        ? { ...item, blendMode: node.appearance.blendMode }
        : item,
    ),
  };
  const self: EvaluatedNode[] =
    plainItems.length > 0
      ? [
          {
            node: { ...node, appearance },
            clipPolygons: ctx.clipPolygons,
            maskShapes: ctx.maskShapes,
            maskInvert: ctx.maskInvert,
            maskClip: ctx.maskClip,
          },
        ]
      : [];
  // Items are stored top-first; expanded strokes keep their stack place
  // approximately by painting before the remaining plain items when the
  // brush stroke was the top item, after otherwise.
  const brushWasTop = node.appearance.items[0]?.brushId !== undefined;
  return brushWasTop ? [...self, ...expanded] : [...expanded, ...self];
}

function evaluateSymbol(
  doc: VectorDocument,
  node: Extract<VectorNode, { kind: 'symbol' }>,
  ctx: Context,
): EvaluatedNode[] {
  const symbol = doc.symbols.find((s) => s.id === node.symbolId);
  if (!symbol) return [];
  const bounds = symbolBounds(symbol);
  const scaleX = node.width / Math.max(bounds.width, 1);
  const scaleY = node.height / Math.max(bounds.height, 1);
  const centre = { x: node.x + node.width / 2, y: node.y + node.height / 2 };
  const rad = ((node.rotation ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const guides = symbol.sliceGuides;
  const mapAxis = (
    value: number,
    start: number,
    size: number,
    targetStart: number,
    targetSize: number,
    guideStart?: number,
    guideEnd?: number,
  ): number => {
    const local = value - start;
    if (guideStart === undefined || guideEnd === undefined) {
      return targetStart + local * (targetSize / Math.max(size, 1));
    }
    // 9-slice: corners keep their size, the middle stretches.
    const middle = Math.max(size - guideStart - guideEnd, 1);
    const targetMiddle = Math.max(targetSize - guideStart - guideEnd, 1);
    if (local < guideStart) return targetStart + local;
    if (local > size - guideEnd) return targetStart + targetSize - (size - local);
    return targetStart + guideStart + ((local - guideStart) / middle) * targetMiddle;
  };
  const map = (p: Vec): Vec => {
    const mapped = {
      x: mapAxis(p.x, bounds.x, bounds.width, node.x, node.width, guides?.left, guides?.right),
      y: mapAxis(p.y, bounds.y, bounds.height, node.y, node.height, guides?.top, guides?.bottom),
    };
    if (!node.rotation) return mapped;
    const dx = mapped.x - centre.x;
    const dy = mapped.y - centre.y;
    return { x: centre.x + dx * cos - dy * sin, y: centre.y + dx * sin + dy * cos };
  };
  const transform = (child: VectorNode): VectorNode => {
    if (child.kind === 'group') {
      return {
        ...child,
        children: child.children.map(transform),
        opacityMask: child.opacityMask
          ? { ...child.opacityMask, nodes: child.opacityMask.nodes.map(transform) }
          : undefined,
      };
    }
    if (child.kind === 'symbol') {
      const topLeft = map({ x: child.x, y: child.y });
      return {
        ...child,
        x: topLeft.x,
        y: topLeft.y,
        width: child.width * scaleX,
        height: child.height * scaleY,
        rotation: (child.rotation ?? 0) + (node.rotation ?? 0),
      };
    }
    if (child.kind === 'shape' && !guides && !node.rotation) {
      const topLeft = map({ x: child.x, y: child.y });
      return {
        ...child,
        x: topLeft.x,
        y: topLeft.y,
        width: child.width * scaleX,
        height: child.height * scaleY,
      };
    }
    if (child.kind === 'text' && !guides && !node.rotation && Math.abs(scaleX - scaleY) < 1e-9) {
      const pos = map({ x: child.x, y: child.y });
      return { ...child, x: pos.x, y: pos.y, fontSize: child.fontSize * scaleX };
    }
    return {
      kind: 'path',
      id: child.id,
      name: child.name,
      subpaths: mapSubpaths(nodeSubpaths(child), map),
      fillRule: child.kind === 'path' ? child.fillRule : undefined,
      appearance: child.appearance,
      visible: child.visible,
      locked: child.locked,
    };
  };
  const overrides = symbol.kind === 'dynamic' ? node.overrides : undefined;
  const recolor = (child: VectorNode): VectorNode => {
    if (!overrides?.fillColor && !overrides?.strokeColor) return child;
    if (child.kind === 'group') return { ...child, children: child.children.map(recolor) };
    return {
      ...child,
      appearance: {
        ...child.appearance,
        items: child.appearance.items.map((item) => {
          const color = item.kind === 'fill' ? overrides.fillColor : overrides.strokeColor;
          return color ? { ...item, paint: solidPaint(color) } : item;
        }),
      },
    };
  };
  const childCtx: Context = {
    ...ctx,
    opacity: ctx.opacity * node.appearance.opacity * (overrides?.opacity ?? 1),
  };
  return evaluateNodes(doc, symbol.nodes.map((child) => recolor(transform(child))), childCtx);
}

function evaluateNodes(doc: VectorDocument, nodes: VectorNode[], ctx: Context): EvaluatedNode[] {
  const result: EvaluatedNode[] = [];
  for (const node of nodes) {
    if (!node.visible) continue;
    if (node.kind === 'group') {
      const groupCtx: Context = { ...ctx, opacity: ctx.opacity * node.appearance.opacity };
      if (node.opacityMask) {
        groupCtx.maskShapes = maskShapesOf(node.opacityMask.nodes, doc);
        groupCtx.maskInvert = node.opacityMask.invert;
        groupCtx.maskClip = node.opacityMask.clip;
      }
      if (node.clip && node.children.length > 0) {
        const clipNode = node.children[node.children.length - 1];
        const clipPolygons = nodeSubpaths(clipNode)
          .filter((sp) => sp.closed)
          .map((sp) => flattenSubpath(sp));
        const clippedCtx: Context = {
          ...groupCtx,
          clipPolygons: [...(ctx.clipPolygons ?? []), ...clipPolygons],
        };
        result.push(...evaluateNodes(doc, node.children.slice(0, -1), clippedCtx));
        if (node.clipAppearanceRetained) {
          result.push(...evaluateNodes(doc, [clipNode], groupCtx));
        }
      } else {
        result.push(...evaluateNodes(doc, node.children, groupCtx));
      }
      continue;
    }
    if (node.kind === 'symbol') {
      result.push(...evaluateSymbol(doc, node, ctx));
      continue;
    }
    result.push(...withContext(doc, node, ctx));
  }
  return result;
}

/** Flatten the whole document to renderable nodes (paint order). */
export function evaluateDocument(doc: VectorDocument): EvaluatedNode[] {
  return evaluateNodes(doc, doc.nodes, { opacity: 1 });
}

/** Expand one symbol instance to plain nodes (break link / expand). */
export function expandSymbolInstance(
  doc: VectorDocument,
  instance: Extract<VectorNode, { kind: 'symbol' }>,
): VectorNode[] {
  return evaluateSymbol(doc, instance, { opacity: 1 }).map((evaluated) => ({
    ...evaluated.node,
    id: newId(evaluated.node.kind),
  }));
}

/**
 * Expand Appearance for selected nodes: brushes, width profiles and
 * symbol instances become plain paths/groups; masks stay live.
 */
export function expandAppearance(doc: VectorDocument, ids: string[]): VectorDocument {
  const idSet = new Set(ids);
  const expandNode = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group') {
      if (!idSet.has(node.id)) return [{ ...node, children: node.children.flatMap(expandNode) }];
      return [
        {
          ...node,
          children: node.children.flatMap((child) =>
            expandNode({ ...child, id: child.id }),
          ),
        },
      ];
    }
    if (!idSet.has(node.id)) return [node];
    if (node.kind === 'symbol') {
      return [
        {
          kind: 'group',
          id: newId('group'),
          name: node.name,
          children: expandSymbolInstance(doc, node),
          appearance: { items: [], opacity: 1 },
          visible: node.visible,
          locked: node.locked,
        },
      ];
    }
    const evaluated = withContext(doc, node, { opacity: 1 });
    return evaluated.map((e) => ({ ...e.node, id: newId(e.node.kind) }));
  };
  // Group children expand when the group itself is selected.
  const expandAll = (nodes: VectorNode[], force: boolean): VectorNode[] =>
    nodes.flatMap((node) => {
      if (node.kind === 'group') {
        return [
          {
            ...node,
            children: expandAll(node.children, force || idSet.has(node.id)),
          },
        ];
      }
      return force || idSet.has(node.id) ? expandNode({ ...node }) : [node];
    });
  return { ...doc, nodes: expandAll(doc.nodes, false) };
}

export type IsolationKind = 'symbol' | 'group-contents' | 'group-mask' | 'group-clip';

/**
 * Apply an isolation-mode edit back to the document it came from:
 * symbol definitions update every instance; group contents/mask/clip
 * parts slot back into their group.
 */
export function applyIsolationEdit(
  base: VectorDocument,
  kind: IsolationKind,
  id: string,
  edited: VectorNode[],
): VectorDocument {
  if (kind === 'symbol') {
    return {
      ...base,
      symbols: base.symbols.map((symbol) =>
        symbol.id === id ? { ...symbol, nodes: edited } : symbol,
      ),
    };
  }
  const mapGroup = (node: VectorNode): VectorNode => {
    if (node.kind !== 'group') return node;
    const mapped = { ...node, children: node.children.map(mapGroup) };
    if (node.id !== id) return mapped;
    if (kind === 'group-mask' && node.opacityMask) {
      return { ...mapped, opacityMask: { ...node.opacityMask, nodes: edited } };
    }
    if (kind === 'group-clip') {
      return { ...mapped, children: [...node.children.slice(0, -1), ...edited] };
    }
    return {
      ...mapped,
      children: node.clip ? [...edited, node.children[node.children.length - 1]] : edited,
    };
  };
  return { ...base, nodes: base.nodes.map(mapGroup) };
}
