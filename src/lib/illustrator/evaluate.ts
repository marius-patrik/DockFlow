import { colorToRgba01, paintBaseColor } from './appearance';
import { expandStrokeItem } from './brushes';
import {
  blendIntermediate,
  blendStepCount,
  envelopeMapPoint,
  repeatTransforms,
  spinePointAt,
} from './containers';
import {
  applyGeometryEffect,
  densifySubpaths,
  mapSubpathPoints,
  offsetSubpaths,
  outlineStrokeSubpaths,
  subpathsBounds,
  transformEffectCopies,
} from './effects';
import {
  type Appearance,
  fillItem,
  flattenSubpath,
  type LiveEffect,
  newId,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  solidPaint,
  strokeItem,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import { applyMatrix, rotateMatrix } from './path-ops';
import { effectiveLayerState } from './structure';
import { symbolBounds } from './symbols';
import { evaluateThreeD, shadeColor, threeDFrontBounds } from './three-d';

/**
 * Document evaluation (parity §11/§12/§14/§16/§17): flatten groups, symbol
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
  clipPolygons?: Vec[][] | undefined;
  maskShapes?: MaskShape[] | undefined;
  maskInvert?: boolean | undefined;
  maskClip?: boolean | undefined;
}

interface Context {
  opacity: number;
  clipPolygons?: Vec[][] | undefined;
  maskShapes?: MaskShape[] | undefined;
  maskInvert?: boolean | undefined;
  maskClip?: boolean | undefined;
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

type LeafNode = Exclude<VectorNode, { kind: 'group' } | { kind: 'symbol' }>;

function toPathNode(node: LeafNode, subpaths: Subpath[], appearance?: Appearance): LeafNode {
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

function silhouetteNode(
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
function applyEffects(doc: VectorDocument, node: LeafNode, ctx: Context): EvaluatedNode[] | null {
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

function applyOneEffect(doc: VectorDocument, node: LeafNode, effect: LiveEffect): LeafNode[] {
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
function mapEvaluatedGeometry(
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

function withContext(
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

type GroupNodeT = Extract<VectorNode, { kind: 'group' }>;

/**
 * Live Paint group (§3): painted faces render first, source paths
 * render stroke-only over them, painted edges render last.
 */
function evaluateLivePaint(doc: VectorDocument, node: GroupNodeT, ctx: Context): EvaluatedNode[] {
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
function evaluateCompoundShape(node: GroupNodeT, ctx: Context): EvaluatedNode[] {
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

function evaluateEnvelope(doc: VectorDocument, node: GroupNodeT, ctx: Context): EvaluatedNode[] {
  const spec = node.envelope;
  if (!spec) return evaluateNodes(doc, node.children, ctx);
  const bounds = nodeBounds({ ...node, envelope: undefined });
  const contents = evaluateNodes(doc, node.children, ctx);
  const segment = Math.max(Math.min(bounds.width, bounds.height) / (24 * (spec.fidelity / 100)), 2);
  const mapped = mapEvaluatedGeometry(
    contents,
    (point) => envelopeMapPoint(spec, bounds, point),
    segment,
  );
  // Envelope options (§14): preserveShape keeps each object rigid (moved by
  // its centroid's envelope displacement); distortPattern/distortGradient
  // off leaves those paints registered to the object instead of the warp.
  return mapped.map((entry, index) => {
    let node = entry.node;
    if (spec.preserveShape) {
      const original = contents[index]?.node;
      if (original) {
        const b = nodeBounds(original);
        const centroid = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        const moved = envelopeMapPoint(spec, bounds, centroid);
        const dx = moved.x - centroid.x;
        const dy = moved.y - centroid.y;
        node = toPathNode(
          original,
          nodeSubpaths(original).map((sp) => ({
            closed: sp.closed,
            anchors: sp.anchors.map((a) => ({
              ...a,
              point: { x: a.point.x + dx, y: a.point.y + dy },
              inHandle: a.inHandle ? { x: a.inHandle.x + dx, y: a.inHandle.y + dy } : undefined,
              outHandle: a.outHandle
                ? { x: a.outHandle.x + dx, y: a.outHandle.y + dy }
                : undefined,
            })),
          })),
          original.appearance,
        );
      }
    }
    if (!spec.distortPattern || !spec.distortGradient || !spec.distortAppearance) {
      node = {
        ...node,
        appearance: {
          ...node.appearance,
          items: node.appearance.items.map((item) => {
            if (!item.paint) return item;
            if (item.paint.type === 'pattern' && !spec.distortPattern)
              return { ...item, paint: { ...item.paint, rotation: 0, offsetX: 0, offsetY: 0 } };
            if (item.paint.type === 'gradient' && !spec.distortGradient)
              return { ...item, paint: { ...item.paint, vector: undefined } };
            return item;
          }),
          effects: spec.distortAppearance ? node.appearance.effects : undefined,
        },
      };
    }
    return { ...entry, node };
  });
}

function evaluateBlend(doc: VectorDocument, node: GroupNodeT, ctx: Context): EvaluatedNode[] {
  const spec = node.blend;
  const [first, second] = node.children;
  if (!spec || !first || !second) return evaluateNodes(doc, node.children, ctx);
  const steps = blendStepCount(spec, first, second, doc);
  const result: EvaluatedNode[] = [];
  const centreOf = (n: VectorNode): Vec => {
    const b = nodeBounds(n);
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const aCentre = centreOf(first);
  const bCentre = centreOf(second);
  const baseAngle = Math.atan2(bCentre.y - aCentre.y, bCentre.x - aCentre.x);
  for (let i = 0; i <= steps + 1; i++) {
    const t = i / (steps + 1);
    const source =
      i === 0 ? first : i === steps + 1 ? second : blendIntermediate(doc, first, second, t);
    let evaluated = evaluateNodes(doc, [source], ctx);
    if (spec.spine && i > 0 && i <= steps) {
      const spine = spinePointAt(spec, first, second, t);
      const linear = {
        x: aCentre.x + (bCentre.x - aCentre.x) * t,
        y: aCentre.y + (bCentre.y - aCentre.y) * t,
      };
      const shift = { x: spine.point.x - linear.x, y: spine.point.y - linear.y };
      evaluated = mapEvaluatedGeometry(evaluated, (point) => ({
        x: point.x + shift.x,
        y: point.y + shift.y,
      }));
      if (spec.orientation === 'path') {
        const delta = ((spine.angle - baseAngle) * 180) / Math.PI;
        evaluated = mapEvaluatedGeometry(evaluated, (point) =>
          applyMatrix(rotateMatrix(delta, spine.point), point),
        );
      }
    }
    result.push(...evaluated);
  }
  return result;
}

function evaluateRepeat(doc: VectorDocument, node: GroupNodeT, ctx: Context): EvaluatedNode[] {
  const spec = node.repeat;
  if (!spec) return evaluateNodes(doc, node.children, ctx);
  const bounds = nodeBounds({ ...node, repeat: undefined });
  const source = evaluateNodes(doc, node.children, ctx);
  const result: EvaluatedNode[] = [];
  for (const matrix of repeatTransforms(spec, bounds)) {
    result.push(...mapEvaluatedGeometry(source, (point) => applyMatrix(matrix, point), 100000));
  }
  return result;
}

/**
 * Group/layer appearance (§7): fill/stroke items targeted at a group
 * or layer paint over the union of the contained artwork, above the
 * contents, in stack order. Effects are stripped here — group effects
 * already map the contents (and this overlay) together below.
 */
function containedAppearanceOverlay(
  entries: EvaluatedNode[],
  appearance: Appearance,
  opacity: number,
  id: string,
  name: string,
  ctx: Context,
): EvaluatedNode[] {
  const items = appearance.items.filter((item) => item.visible);
  if (items.length === 0 || entries.length === 0) return [];
  const subpaths = entries.flatMap((entry) => nodeSubpaths(entry.node));
  if (subpaths.length === 0) return [];
  return [
    {
      node: {
        kind: 'path',
        id,
        name,
        subpaths,
        fillRule: 'evenodd',
        appearance: { ...appearance, items, effects: undefined, opacity },
        visible: true,
        locked: false,
      },
      clipPolygons: ctx.clipPolygons,
      maskShapes: ctx.maskShapes,
      maskInvert: ctx.maskInvert,
      maskClip: ctx.maskClip,
    },
  ];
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
      let groupResult: EvaluatedNode[];
      if (node.compoundShape) {
        groupResult = evaluateCompoundShape(node, groupCtx);
      } else if (node.livePaint) {
        groupResult = evaluateLivePaint(doc, node, groupCtx);
      } else if (node.envelope) {
        groupResult = evaluateEnvelope(doc, node, groupCtx);
      } else if (node.blend) {
        groupResult = evaluateBlend(doc, node, groupCtx);
      } else if (node.repeat) {
        groupResult = evaluateRepeat(doc, node, groupCtx);
      } else if (node.clip && node.children.length > 0) {
        const clipNode = node.children[node.children.length - 1];
        const clipPolygons = nodeSubpaths(clipNode)
          .filter((sp) => sp.closed)
          .map((sp) => flattenSubpath(sp));
        const clippedCtx: Context = {
          ...groupCtx,
          clipPolygons: [...(ctx.clipPolygons ?? []), ...clipPolygons],
        };
        groupResult = evaluateNodes(doc, node.children.slice(0, -1), clippedCtx);
        if (node.clipAppearanceRetained) {
          groupResult.push(...evaluateNodes(doc, [clipNode], groupCtx));
        }
      } else {
        groupResult = evaluateNodes(doc, node.children, groupCtx);
      }
      // Plain/clip group appearance items paint over contained artwork.
      if (!node.compoundShape && !node.livePaint && !node.envelope && !node.blend && !node.repeat) {
        groupResult.push(
          ...containedAppearanceOverlay(
            groupResult,
            node.appearance,
            groupCtx.opacity,
            `${node.id}-group-appearance`,
            `${node.name} appearance`,
            groupCtx,
          ),
        );
      }
      // Group-level live effects map the evaluated contents together.
      const groupEffects = (node.appearance.effects ?? []).filter((effect) => effect.visible);
      for (const effect of groupEffects) {
        const allSubpaths = groupResult.flatMap((entry) => nodeSubpaths(entry.node));
        const bounds = subpathsBounds(allSubpaths);
        const geometryProbe = applyGeometryEffect(allSubpaths, effect, bounds);
        if (geometryProbe) {
          groupResult = groupResult.flatMap((entry) => {
            const subpaths = nodeSubpaths(entry.node);
            const mapped = applyGeometryEffect(subpaths, effect, bounds) ?? subpaths;
            return [{ ...entry, node: toPathNode(entry.node, mapped, entry.node.appearance) }];
          });
        }
      }
      result.push(...groupResult);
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
export function evaluateDocument(
  doc: VectorDocument,
  options: { forPrint?: boolean | undefined } = {},
): EvaluatedNode[] {
  // Layers (§13): hidden layers never render; template layers dim on
  // screen and, with non-printing layers, drop out of print/export;
  // outline layers render stroke-only in the layer colour; layer
  // appearance opacity multiplies contained artwork.
  const result: EvaluatedNode[] = [];
  const layerEntries = new Map<string, EvaluatedNode[]>();
  const layerLastIndex = new Map<string, number>();
  for (const node of doc.nodes) {
    const state = effectiveLayerState(doc, node.layerId);
    if (!state.visible) continue;
    if (options.forPrint && !state.print) continue;
    const layer = doc.layers.find((l) => l.id === node.layerId);
    const opacity =
      (layer?.appearance?.opacity ?? 1) * (state.template ? state.dimImages / 100 : 1);
    const evaluated = evaluateNodes(doc, [node], { opacity });
    if (state.outline) {
      for (const entry of evaluated) {
        result.push({
          ...entry,
          node: {
            ...entry.node,
            appearance: {
              items: [strokeItem(solidPaint(state.color), 1)],
              opacity: entry.node.appearance.opacity,
            },
          },
        });
      }
    } else {
      result.push(...evaluated);
      if (layer?.appearance && !state.outline) {
        const entries = layerEntries.get(layer.id) ?? [];
        entries.push(...evaluated);
        layerEntries.set(layer.id, entries);
        layerLastIndex.set(layer.id, result.length);
      }
    }
  }
  // Layer appearance items paint over that layer's artwork (§7),
  // inserted after the layer's last node so other layers keep order.
  const overlays = [...layerEntries.entries()]
    .map(([layerId, entries]) => {
      const layer = doc.layers.find((l) => l.id === layerId);
      if (!layer?.appearance) return null;
      const overlay = containedAppearanceOverlay(
        entries,
        layer.appearance,
        layer.appearance.opacity,
        `${layer.id}-layer-appearance`,
        `${layer.name} appearance`,
        { opacity: 1 },
      );
      return overlay.length ? { at: layerLastIndex.get(layerId) ?? result.length, overlay } : null;
    })
    .filter((entry): entry is { at: number; overlay: EvaluatedNode[] } => entry !== null)
    .sort((a, b) => b.at - a.at);
  for (const { at, overlay } of overlays) result.splice(at, 0, ...overlay);
  return result;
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
          children: node.children.flatMap((child) => expandNode({ ...child, id: child.id })),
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
        const selected = force || idSet.has(node.id);
        if (
          selected &&
          (node.compoundShape ||
            node.envelope ||
            node.blend ||
            node.repeat ||
            (node.appearance.effects ?? []).length > 0)
        ) {
          // Envelope/blend/repeat/group effects bake to plain artwork.
          return [
            {
              kind: 'group' as const,
              id: newId('group'),
              name: node.name,
              children: evaluateNodes(doc, [node], { opacity: 1 }).map((entry) => ({
                ...entry.node,
                id: newId(entry.node.kind),
                appearance: { ...entry.node.appearance, effects: undefined },
              })),
              appearance: { items: [], opacity: 1 },
              visible: node.visible,
              locked: node.locked,
            },
          ];
        }
        return [
          {
            ...node,
            children: expandAll(node.children, selected),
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
