/** Part 1 of 2 — split from ../evaluate.ts; entry re-exports all parts. */
import { colorToRgba01, paintBaseColor } from '../appearance';
import { expandStrokeItem } from '../brushes';
import {
  applyGeometryEffect,
  densifySubpaths,
  mapSubpathPoints,
  offsetSubpaths,
  outlineStrokeSubpaths,
  subpathsBounds,
  transformEffectCopies,
} from '../effects';
import {
  type Appearance,
  fillItem,
  flattenSubpath,
  type LiveEffect,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../model';
import { symbolBounds } from '../symbols';
import { evaluateThreeD, shadeColor, threeDFrontBounds } from '../three-d';
import { evaluateNodes } from './part-02';

export interface MaskShape {
  points: Vec[];
  /** 0..1 luminance of the mask artwork fill. */
  luminance: number;
  opacity: number;
}

export interface EvaluatedNode {
  node: Exclude<VectorNode, { kind: 'group' } | { kind: 'symbol' }>;
  /** Clipping polygons (even-odd); absent = unclipped. */
  clipPolygons?: Vec[][] | undefined;
  maskShapes?: MaskShape[] | undefined;
  maskInvert?: boolean | undefined;
  maskClip?: boolean | undefined;
}

export interface Context {
  opacity: number;
  clipPolygons?: Vec[][] | undefined;
  maskShapes?: MaskShape[] | undefined;
  maskInvert?: boolean | undefined;
  maskClip?: boolean | undefined;
}

export const mapSubpaths = (subpaths: Subpath[], map: (p: Vec) => Vec): Subpath[] =>
  subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
      smooth: a.smooth,
    })),
  }));

export function luminanceOf(node: VectorNode, doc: VectorDocument): number {
  const fill = node.appearance.items.find((i) => i.kind === 'fill' && i.visible);
  const color = fill ? paintBaseColor(fill.paint, doc.swatches) : null;
  if (!color) return 1;
  const rgba = colorToRgba01(color);
  return 0.2126 * rgba.r + 0.7152 * rgba.g + 0.0722 * rgba.b;
}

export function maskShapesOf(nodes: VectorNode[], doc: VectorDocument): MaskShape[] {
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

export type LeafNode = Exclude<VectorNode, { kind: 'group' } | { kind: 'symbol' }>;

export function toPathNode(node: LeafNode, subpaths: Subpath[], appearance?: Appearance): LeafNode {
  return {
    kind: 'path',
    id: node.id,
    name: node.name,
    subpaths,
    fillRule: node.kind === 'path' ? node.fillRule : undefined,
    appearance: appearance ?? node.appearance,
    visible: node.visible,
    locked: node.locked,
    altText: node.altText,
    decorative: node.decorative,
    hyperlink: node.hyperlink,
  };
}

export function silhouetteNode(
  node: LeafNode,
  subpaths: Subpath[],
  color: string,
  opacity: number,
): LeafNode {
  return toPathNode(node, subpaths, {
    items: [fillItem(solidPaint(color))],
    opacity: Math.max(0, Math.min(1, opacity)),
  });
}

/**
 * Live-effect stack evaluation (parity §17): geometry effects map the
 * artwork, shadow/glow/feather add silhouette layers, Transform
 * multiplies copies. The result re-enters withContext with effects
 * stripped, so brush strokes and blend modes still compose.
 */
export function applyEffects(
  doc: VectorDocument,
  node: LeafNode,
  ctx: Context,
): EvaluatedNode[] | null {
  const effects = (node.appearance.effects ?? []).filter((effect) => effect.visible);
  if (effects.length === 0) return null;
  let current: LeafNode[] = [{ ...node, appearance: { ...node.appearance, effects: undefined } }];
  for (const effect of effects) {
    const next: LeafNode[] = [];
    for (const item of current) {
      next.push(...applyOneEffect(doc, item, effect));
    }
    current = next;
  }
  return current.flatMap((item) => withContext(doc, item, ctx));
}

export function applyOneEffect(
  doc: VectorDocument,
  node: LeafNode,
  effect: LiveEffect,
): LeafNode[] {
  const subpaths = nodeSubpaths(node);
  const bounds = subpaths.length > 0 ? subpathsBounds(subpaths) : nodeBounds(node);
  if (
    effect.kind === '3d-extrude' ||
    effect.kind === '3d-revolve' ||
    effect.kind === '3d-inflate' ||
    effect.kind === '3d-rotate'
  ) {
    const faces = evaluateThreeD(subpaths, effect);
    const fill = node.appearance.items.find((item) => item.kind === 'fill' && item.visible);
    const baseColor = (fill && paintBaseColor(fill.paint, doc.swatches)) || '#4f8ff7';
    const result: LeafNode[] = faces.map((face) => {
      const faceSubpaths: Subpath[] = [
        { closed: true, anchors: face.points.map((point) => ({ point })) },
      ];
      if (effect.surface === 'wireframe') {
        return toPathNode(node, faceSubpaths, {
          items: [strokeItem(solidPaint(baseColor), 1)],
          opacity: node.appearance.opacity,
        });
      }
      return toPathNode(node, faceSubpaths, {
        items: [fillItem(solidPaint(shadeColor(baseColor, face.shade)))],
        opacity: node.appearance.opacity,
      });
    });
    // Map art: symbol artwork scaled onto the front-face bounds.
    const symbol = effect.mapArtSymbolId
      ? doc.symbols.find((s) => s.id === effect.mapArtSymbolId)
      : undefined;
    if (symbol && faces.length > 0) {
      const target = threeDFrontBounds(faces);
      const symbolBoundsBox = symbolBounds(symbol);
      const sx = target.width / Math.max(1, symbolBoundsBox.width);
      const sy = target.height / Math.max(1, symbolBoundsBox.height);
      for (const entry of evaluateNodes(doc, symbol.nodes, { opacity: 1 })) {
        const mapped = mapSubpaths(nodeSubpaths(entry.node), (p) => ({
          x: target.x + (p.x - symbolBoundsBox.x) * sx,
          y: target.y + (p.y - symbolBoundsBox.y) * sy,
        }));
        result.push(toPathNode(entry.node, mapped));
      }
    }
    return result;
  }
  const geometry = applyGeometryEffect(subpaths, effect, bounds);
  if (geometry) {
    if (effect.kind === 'scribble') {
      const stroke = node.appearance.items.find((item) => item.kind === 'stroke');
      const fill = node.appearance.items.find((item) => item.kind === 'fill');
      const paint = stroke?.paint ?? fill?.paint ?? solidPaint('#1c1c1e');
      return [
        toPathNode(node, geometry, {
          items: [strokeItem(paint, effect.strokeWidth)],
          opacity: node.appearance.opacity,
        }),
      ];
    }
    const result = [toPathNode(node, geometry)];
    if (effect.kind === 'puppet-warp' && effect.showMesh) {
      const divisions = effect.density === 'more' ? 12 : effect.density === 'fewer' ? 4 : 8;
      const mesh: Subpath[] = [];
      for (let i = 0; i <= divisions; i++) {
        const t = i / divisions;
        mesh.push({
          closed: false,
          anchors: [
            { point: { x: bounds.x + t * bounds.width, y: bounds.y } },
            { point: { x: bounds.x + t * bounds.width, y: bounds.y + bounds.height } },
          ],
        });
        mesh.push({
          closed: false,
          anchors: [
            { point: { x: bounds.x, y: bounds.y + t * bounds.height } },
            { point: { x: bounds.x + bounds.width, y: bounds.y + t * bounds.height } },
          ],
        });
      }
      result.push(
        toPathNode(node, mesh, {
          items: [strokeItem(solidPaint('#868e96'), 0.5)],
          opacity: 0.6,
        }),
      );
    }
    return result;
  }
  switch (effect.kind) {
    case 'transform':
      return transformEffectCopies(subpaths, effect, bounds).map((copy) => toPathNode(node, copy));
    case 'drop-shadow': {
      const shifted = mapSubpathPoints(subpaths, (p) => ({
        x: p.x + effect.offsetX,
        y: p.y + effect.offsetY,
      }));
      const layers = [0, effect.blur / 2, -effect.blur / 2].map((spread, index) =>
        silhouetteNode(
          node,
          offsetSubpaths(shifted, spread),
          effect.color,
          effect.opacity * (index === 0 ? 0.7 : 0.25),
        ),
      );
      return [...layers, node];
    }
    case 'outer-glow':
      return [
        silhouetteNode(
          node,
          offsetSubpaths(subpaths, effect.blur),
          effect.color,
          effect.opacity * 0.6,
        ),
        silhouetteNode(
          node,
          offsetSubpaths(subpaths, effect.blur / 2),
          effect.color,
          effect.opacity * 0.5,
        ),
        node,
      ];
    case 'inner-glow':
      return [
        node,
        silhouetteNode(
          node,
          offsetSubpaths(subpaths, -effect.blur),
          effect.color,
          effect.opacity * 0.45,
        ),
      ];
    case 'feather':
      return [
        silhouetteNode(node, offsetSubpaths(subpaths, effect.radius), '#000000', 0.18),
        silhouetteNode(node, offsetSubpaths(subpaths, effect.radius / 2), '#000000', 0.22),
        { ...node, appearance: { ...node.appearance, opacity: node.appearance.opacity * 0.92 } },
      ];
    case 'outline-object':
      return [
        {
          ...node,
          appearance: {
            ...node.appearance,
            items: node.appearance.items.map((item) =>
              item.kind === 'fill'
                ? { ...strokeItem(item.paint, 1.5), id: item.id, opacity: item.opacity }
                : item,
            ),
          },
        },
      ];
    case 'outline-stroke': {
      const stroke = node.appearance.items.find((item) => item.kind === 'stroke' && item.visible);
      const weight = stroke?.stroke?.weight ?? 1.5;
      return [
        toPathNode(node, outlineStrokeSubpaths(subpaths, weight), {
          items: [fillItem(stroke?.paint ?? solidPaint('#1c1c1e'))],
          opacity: node.appearance.opacity,
        }),
      ];
    }
    default:
      // Rasterize / SVG filter: parameters ride the appearance stack;
      // vector evaluation is the identity (raster pipeline is §17 rest).
      return [node];
  }
}

/** Map evaluated geometry through a point function (envelope/group fx). */
export function mapEvaluatedGeometry(
  evaluated: EvaluatedNode[],
  map: (p: Vec) => Vec,
  densifySegment = 8,
): EvaluatedNode[] {
  return evaluated.map((entry) => ({
    ...entry,
    node: toPathNode(
      entry.node,
      mapSubpathPoints(densifySubpaths(nodeSubpaths(entry.node), densifySegment), map),
      entry.node.appearance,
    ),
  }));
}

export function withContext(
  doc: VectorDocument,
  node: Exclude<VectorNode, { kind: 'group' } | { kind: 'symbol' }>,
  ctx: Context,
): EvaluatedNode[] {
  const effected = applyEffects(doc, node, ctx);
  if (effected) return effected;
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

export function evaluateSymbol(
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
    guideStart?: number | undefined,
    guideEnd?: number | undefined,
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
  return evaluateNodes(
    doc,
    symbol.nodes.map((child) => recolor(transform(child))),
    childCtx,
  );
}

export type GroupNodeT = Extract<VectorNode, { kind: 'group' }>;

/**
 * Live Paint group (§3): painted faces render first, source paths
 * render stroke-only over them, painted edges render last.
 */
export function evaluateLivePaint(
  doc: VectorDocument,
  node: GroupNodeT,
  ctx: Context,
): EvaluatedNode[] {
  const spec = node.livePaint;
  if (!spec) return evaluateNodes(doc, node.children, ctx);
  const result: EvaluatedNode[] = [];
  for (const face of spec.faces) {
    if (!face.fill) continue;
    result.push({
      node: {
        kind: 'path',
        id: `${node.id}-${face.id}`,
        name: 'Live Paint face',
        subpaths: face.rings.map((ring) => ({
          closed: true,
          anchors: ring.map((point) => ({ point })),
        })),
        fillRule: 'evenodd',
        appearance: { items: [fillItem(face.fill)], opacity: ctx.opacity },
        visible: true,
        locked: false,
      },
      clipPolygons: ctx.clipPolygons,
      maskShapes: ctx.maskShapes,
      maskInvert: ctx.maskInvert,
      maskClip: ctx.maskClip,
    });
  }
  const strokeOnly = node.children.map((child) => ({
    ...child,
    appearance: {
      ...child.appearance,
      items: child.appearance.items.filter((item) => item.kind === 'stroke'),
    },
  })) as VectorNode[];
  result.push(...evaluateNodes(doc, strokeOnly, ctx));
  for (const edge of spec.edges) {
    if (!edge.stroke) continue;
    result.push({
      node: {
        kind: 'path',
        id: `${node.id}-${edge.id}`,
        name: 'Live Paint edge',
        subpaths: [{ closed: false, anchors: edge.points.map((point) => ({ point })) }],
        appearance: {
          items: [strokeItem(edge.stroke, edge.weight)],
          opacity: ctx.opacity,
        },
        visible: true,
        locked: false,
      },
      clipPolygons: ctx.clipPolygons,
      maskShapes: ctx.maskShapes,
      maskInvert: ctx.maskInvert,
      maskClip: ctx.maskClip,
    });
  }
  return result;
}

/**
 * Compound shape (§6): the stored boolean rings render with the group
 * appearance; operands stay editable children and do not render.
 */
export function evaluateCompoundShape(node: GroupNodeT, ctx: Context): EvaluatedNode[] {
  const spec = node.compoundShape;
  if (!spec || spec.rings.length === 0) return [];
  return [
    {
      node: {
        kind: 'path',
        id: node.id,
        name: node.name,
        subpaths: spec.rings.map((ring) => ({
          closed: true,
          anchors: ring.map((point) => ({ point })),
        })),
        fillRule: 'evenodd',
        appearance: { ...node.appearance, opacity: ctx.opacity },
        visible: true,
        locked: node.locked,
      },
      clipPolygons: ctx.clipPolygons,
      maskShapes: ctx.maskShapes,
      maskInvert: ctx.maskInvert,
      maskClip: ctx.maskClip,
    },
  ];
}
