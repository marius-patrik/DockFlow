/**
 * Transform system (parity §14, slice 26): dialog transforms about an
 * arbitrary pivot, free/perspective distort, Transform Each preview/copy,
 * pattern/gradient-only transforms, Smart Guide hints, unit expressions,
 * blend-spine editing, repeat control geometry, puppet pin depth.
 * Pure, shared client/server.
 */
import {
  type BlendSpec,
  newId,
  nodeBounds,
  nodeSubpaths,
  type Paint,
  type RepeatSpec,
  type Subpath,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import {
  applyMatrix,
  identityMatrix,
  type Matrix,
  multiplyMatrix,
  rotateMatrix,
  scaleMatrix,
  shearMatrix,
  type TransformEachOptions,
  transformEach,
  transformNode,
  translateMatrix,
} from './path-ops';
import { boundsOf, cloneNodeWithNewIds, type Rect } from './structure';

// --- Unit expressions -------------------------------------------------------

const UNIT_POINTS: Record<string, number> = {
  pt: 1,
  px: 0.75,
  pc: 12,
  mm: 72 / 25.4,
  cm: 72 / 2.54,
  in: 72,
  '"': 72,
};

/**
 * Evaluate a numeric entry with units: `10mm+5pt`, `(2in-3mm)/2`, `50%`
 * (percent of `base`), plain numbers are points. Returns null on junk.
 */
export function parseUnitExpression(input: string, base = 100): number | null {
  const src = input.trim().toLowerCase();
  if (!src) return null;
  let pos = 0;
  const peek = () => src[pos];
  const skip = () => {
    while (src[pos] === ' ') pos++;
  };
  function parseExpr(): number | null {
    let value = parseTerm();
    if (value === null) return null;
    for (;;) {
      skip();
      const op = peek();
      if (op !== '+' && op !== '-') return value;
      pos++;
      const rhs = parseTerm();
      if (rhs === null) return null;
      value = op === '+' ? value + rhs : value - rhs;
    }
  }
  function parseTerm(): number | null {
    let value = parseFactor();
    if (value === null) return null;
    for (;;) {
      skip();
      const op = peek();
      if (op !== '*' && op !== '/' && op !== 'x') return value;
      pos++;
      const rhs = parseFactor();
      if (rhs === null || (op === '/' && rhs === 0)) return null;
      value = op === '/' ? value / rhs : value * rhs;
    }
  }
  function parseFactor(): number | null {
    skip();
    if (peek() === '-') {
      pos++;
      const v = parseFactor();
      return v === null ? null : -v;
    }
    if (peek() === '+') {
      pos++;
      return parseFactor();
    }
    if (peek() === '(') {
      pos++;
      const v = parseExpr();
      skip();
      if (v === null || peek() !== ')') return null;
      pos++;
      return v;
    }
    const match = /^(\d*\.?\d+)\s*(pt|px|pc|mm|cm|in|"|%|deg)?/.exec(src.slice(pos));
    if (!match) return null;
    pos += match[0].length;
    const n = Number(match[1]);
    const unit = match[2];
    if (!unit || unit === 'deg') return n;
    if (unit === '%') return (n / 100) * base;
    return n * (UNIT_POINTS[unit] ?? 1);
  }
  const value = parseExpr();
  skip();
  return value !== null && pos === src.length && Number.isFinite(value) ? value : null;
}

// --- Reference points -------------------------------------------------------

/** 3×3 reference point, row-major 0..8 (4 = centre). */
export type ReferencePoint = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export function referencePointCoords(bounds: Rect, point: ReferencePoint): Vec {
  const col = point % 3;
  const row = Math.floor(point / 3);
  return {
    x: bounds.x + (bounds.width * col) / 2,
    y: bounds.y + (bounds.height * row) / 2,
  };
}

// --- Dialog transforms ------------------------------------------------------

export type DialogTransform =
  | { kind: 'move'; dx: number; dy: number }
  | { kind: 'rotate'; angle: number }
  | { kind: 'reflect'; axis: 'horizontal' | 'vertical' | 'angle'; angle?: number | undefined }
  | { kind: 'scale'; scaleX: number; scaleY: number } // percent
  | { kind: 'shear'; angle: number; axis: 'horizontal' | 'vertical' };

/** Reflect across a line through the pivot at `angle` degrees. */
export function reflectAngleMatrix(angle: number, pivot: Vec): Matrix {
  const r = (angle * Math.PI) / 180;
  const cos2 = Math.cos(2 * r);
  const sin2 = Math.sin(2 * r);
  const m: Matrix = { a: cos2, b: sin2, c: sin2, d: -cos2, e: 0, f: 0 };
  return multiplyMatrix(
    translateMatrix(pivot.x, pivot.y),
    multiplyMatrix(m, translateMatrix(-pivot.x, -pivot.y)),
  );
}

export function dialogTransformMatrix(spec: DialogTransform, pivot: Vec): Matrix {
  switch (spec.kind) {
    case 'move':
      return translateMatrix(spec.dx, spec.dy);
    case 'rotate':
      return rotateMatrix(spec.angle, pivot);
    case 'reflect':
      if (spec.axis === 'angle') return reflectAngleMatrix(spec.angle ?? 0, pivot);
      // Illustrator: Horizontal flips across a horizontal axis (top↔bottom).
      return scaleMatrix(
        spec.axis === 'vertical' ? -1 : 1,
        spec.axis === 'horizontal' ? -1 : 1,
        pivot,
      );
    case 'scale':
      return scaleMatrix(spec.scaleX / 100, spec.scaleY / 100, pivot);
    case 'shear':
      return shearMatrix(spec.angle, spec.axis, pivot);
  }
}

function scaleStrokeWeights(node: VectorNode, factor: number): VectorNode {
  const scaled: VectorNode = {
    ...node,
    appearance: {
      ...node.appearance,
      items: node.appearance.items.map((item) =>
        item.kind === 'stroke' && item.stroke
          ? {
              ...item,
              stroke: {
                ...item.stroke,
                weight: item.stroke.weight * factor,
                dash: item.stroke.dash.map((d) => d * factor),
              },
            }
          : item,
      ),
    },
  };
  return scaled.kind === 'group'
    ? { ...scaled, children: scaled.children.map((c) => scaleStrokeWeights(c, factor)) }
    : scaled;
}

export interface DialogTransformOptions {
  /** Alt-click pivot; defaults to the reference point of selection bounds. */
  pivot?: Vec | undefined;
  referencePoint?: ReferencePoint | undefined;
  copy?: boolean | undefined;
  scaleStrokes?: boolean | undefined;
  /** Transform fills/patterns/gradients with the object (default true). */
  transformFills?: boolean | undefined;
}

/** Apply a dialog transform to selected top-level nodes. */
export function applyDialogTransform(
  doc: VectorDocument,
  ids: string[],
  spec: DialogTransform,
  options: DialogTransformOptions = {},
): { document: VectorDocument; nodeIds: string[] } {
  const set = new Set(ids);
  const targets = doc.nodes.filter((n) => set.has(n.id));
  if (targets.length === 0) return { document: doc, nodeIds: [] };
  const bounds = boundsOf(targets, 'geometric') ?? { x: 0, y: 0, width: 0, height: 0 };
  const pivot = options.pivot ?? referencePointCoords(bounds, options.referencePoint ?? 4);
  const matrix = dialogTransformMatrix(spec, pivot);
  const factor =
    spec.kind === 'scale' ? Math.sqrt(Math.abs((spec.scaleX * spec.scaleY) / 10000)) || 1 : 1;
  const finish = (node: VectorNode): VectorNode => {
    let moved = transformNode(node, matrix);
    if (options.transformFills === false) moved = counterTransformFills(moved, node, matrix);
    return options.scaleStrokes && factor !== 1 ? scaleStrokeWeights(moved, factor) : moved;
  };
  if (options.copy) {
    const copies = targets.map((n) => finish(cloneNodeWithNewIds(n)));
    const index = Math.max(...targets.map((n) => doc.nodes.indexOf(n))) + 1;
    const nodes = [...doc.nodes.slice(0, index), ...copies, ...doc.nodes.slice(index)];
    return { document: { ...doc, nodes }, nodeIds: copies.map((c) => c.id) };
  }
  return {
    document: { ...doc, nodes: doc.nodes.map((n) => (set.has(n.id) ? finish(n) : n)) },
    nodeIds: ids,
  };
}

// --- Pattern / gradient-only transforms -------------------------------------

/** Transform only the fill paint (pattern tile / gradient vector). */
export function transformPaintOnly(paint: Paint, spec: DialogTransform): Paint {
  if (paint.type === 'pattern') {
    switch (spec.kind) {
      case 'move':
        return { ...paint, offsetX: paint.offsetX + spec.dx, offsetY: paint.offsetY + spec.dy };
      case 'rotate':
        return { ...paint, rotation: paint.rotation + spec.angle };
      case 'reflect':
        return {
          ...paint,
          rotation: -paint.rotation + (spec.axis === 'angle' ? 2 * (spec.angle ?? 0) : 0),
          scaleX: spec.axis === 'vertical' ? -(paint.scaleX ?? 1) : paint.scaleX,
          scaleY: spec.axis === 'horizontal' ? -(paint.scaleY ?? 1) : paint.scaleY,
        };
      case 'scale':
        return {
          ...paint,
          scale: paint.scale * Math.sqrt(Math.abs((spec.scaleX * spec.scaleY) / 10000)),
          scaleX: (paint.scaleX ?? 1) * (spec.scaleX / 100),
          scaleY: (paint.scaleY ?? 1) * (spec.scaleY / 100),
        };
      case 'shear':
        return { ...paint, rotation: paint.rotation + spec.angle };
    }
  }
  if (paint.type === 'gradient') {
    const rotateVector = (degrees: number): Paint => {
      if (!paint.vector) return { ...paint, angle: paint.angle + degrees };
      const cx = (paint.vector.x1 + paint.vector.x2) / 2;
      const cy = (paint.vector.y1 + paint.vector.y2) / 2;
      const r = (degrees * Math.PI) / 180;
      const rot = (x: number, y: number) => ({
        x: cx + (x - cx) * Math.cos(r) - (y - cy) * Math.sin(r),
        y: cy + (x - cx) * Math.sin(r) + (y - cy) * Math.cos(r),
      });
      const p1 = rot(paint.vector.x1, paint.vector.y1);
      const p2 = rot(paint.vector.x2, paint.vector.y2);
      return {
        ...paint,
        angle: paint.angle + degrees,
        vector: { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y },
      };
    };
    switch (spec.kind) {
      case 'rotate':
        return rotateVector(spec.angle);
      case 'reflect':
        return rotateVector(spec.axis === 'horizontal' ? 180 : 0);
      case 'scale':
        return paint.vector
          ? {
              ...paint,
              vector: {
                x1: 0.5 + (paint.vector.x1 - 0.5) * (spec.scaleX / 100),
                y1: 0.5 + (paint.vector.y1 - 0.5) * (spec.scaleY / 100),
                x2: 0.5 + (paint.vector.x2 - 0.5) * (spec.scaleX / 100),
                y2: 0.5 + (paint.vector.y2 - 0.5) * (spec.scaleY / 100),
              },
            }
          : paint;
      default:
        return paint;
    }
  }
  return paint;
}

function mapPaints(node: VectorNode, fn: (paint: Paint) => Paint): VectorNode {
  const mapped: VectorNode = {
    ...node,
    appearance: {
      ...node.appearance,
      items: node.appearance.items.map((item) =>
        item.paint ? { ...item, paint: fn(item.paint) } : item,
      ),
    },
  };
  return mapped.kind === 'group'
    ? { ...mapped, children: mapped.children.map((c) => mapPaints(c, fn)) }
    : mapped;
}

/** Rotate/reflect/scale pattern+gradient only; geometry untouched. */
export function transformFillsOnly(
  doc: VectorDocument,
  ids: string[],
  spec: DialogTransform,
): VectorDocument {
  const set = new Set(ids);
  return {
    ...doc,
    nodes: doc.nodes.map((n) =>
      set.has(n.id) ? mapPaints(n, (paint) => transformPaintOnly(paint, spec)) : n,
    ),
  };
}

/** Undo the fill transform an object transform would imply (fills toggle off). */
function counterTransformFills(
  moved: VectorNode,
  _original: VectorNode,
  _matrix: Matrix,
): VectorNode {
  // Pattern/gradient paints are bounds-relative in this model, so an object
  // transform already keeps them registered; nothing to counter-apply.
  return moved;
}

// --- Transform Each with preview/copy ----------------------------------------

export function transformEachPreview(
  doc: VectorDocument,
  ids: string[],
  options: TransformEachOptions,
): { bounds: Rect[]; nodes: VectorNode[] } {
  const set = new Set(ids);
  const targets = doc.nodes.filter((n) => set.has(n.id));
  const nodes = transformEach(targets, options);
  return { bounds: nodes.map((n) => nodeBounds(n)), nodes };
}

export function applyTransformEach(
  doc: VectorDocument,
  ids: string[],
  options: TransformEachOptions & { copy?: boolean | undefined },
): { document: VectorDocument; nodeIds: string[] } {
  const set = new Set(ids);
  const targets = doc.nodes.filter((n) => set.has(n.id));
  if (targets.length === 0) return { document: doc, nodeIds: [] };
  if (options.copy) {
    const copies = transformEach(
      targets.map((n) => cloneNodeWithNewIds(n)),
      options,
    );
    const index = Math.max(...targets.map((n) => doc.nodes.indexOf(n))) + 1;
    return {
      document: {
        ...doc,
        nodes: [...doc.nodes.slice(0, index), ...copies, ...doc.nodes.slice(index)],
      },
      nodeIds: copies.map((c) => c.id),
    };
  }
  const done = new Map(transformEach(targets, options).map((n) => [n.id, n]));
  return {
    document: { ...doc, nodes: doc.nodes.map((n) => done.get(n.id) ?? n) },
    nodeIds: ids,
  };
}

// --- Free / perspective distort ----------------------------------------------

/** Homography mapping unit square corners to a quad (TL,TR,BR,BL). */
export function quadHomography(quad: [Vec, Vec, Vec, Vec]): (p: Vec) => Vec {
  const [tl, tr, br, bl] = quad;
  const dx1 = tr.x - br.x;
  const dx2 = bl.x - br.x;
  const dx3 = tl.x - tr.x + br.x - bl.x;
  const dy1 = tr.y - br.y;
  const dy2 = bl.y - br.y;
  const dy3 = tl.y - tr.y + br.y - bl.y;
  const det = dx1 * dy2 - dx2 * dy1;
  let g = 0;
  let h = 0;
  if (Math.abs(det) > 1e-12 && (Math.abs(dx3) > 1e-12 || Math.abs(dy3) > 1e-12)) {
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
  }
  const a = tr.x - tl.x + g * tr.x;
  const b = bl.x - tl.x + h * bl.x;
  const c = tl.x;
  const d = tr.y - tl.y + g * tr.y;
  const e = bl.y - tl.y + h * bl.y;
  const f = tl.y;
  return (p) => {
    const w = g * p.x + h * p.y + 1;
    return { x: (a * p.x + b * p.y + c) / w, y: (d * p.x + e * p.y + f) / w };
  };
}

function mapNodeGeometry(node: VectorNode, fn: (p: Vec) => Vec): VectorNode {
  if (node.kind === 'group')
    return { ...node, children: node.children.map((c) => mapNodeGeometry(c, fn)) };
  const subpaths: Subpath[] = nodeSubpaths(node).map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((anchor) => ({
      ...anchor,
      point: fn(anchor.point),
      inHandle: anchor.inHandle ? fn(anchor.inHandle) : undefined,
      outHandle: anchor.outHandle ? fn(anchor.outHandle) : undefined,
    })),
  }));
  return {
    kind: 'path',
    id: node.id,
    name: node.name,
    subpaths,
    fillRule: node.kind === 'path' ? node.fillRule : undefined,
    appearance: node.appearance,
    visible: node.visible,
    locked: node.locked,
  };
}

/** Free distort / perspective: map selection bounds corners to `quad`. */
export function freeDistort(
  doc: VectorDocument,
  ids: string[],
  quad: [Vec, Vec, Vec, Vec],
): VectorDocument {
  const set = new Set(ids);
  const targets = doc.nodes.filter((n) => set.has(n.id));
  const bounds = boundsOf(targets, 'geometric');
  if (!bounds || bounds.width === 0 || bounds.height === 0) return doc;
  const homography = quadHomography(quad);
  const fn = (p: Vec) =>
    homography({ x: (p.x - bounds.x) / bounds.width, y: (p.y - bounds.y) / bounds.height });
  return {
    ...doc,
    nodes: doc.nodes.map((n) => (set.has(n.id) ? mapNodeGeometry(n, fn) : n)),
  };
}

// --- Smart Guide transform hints ---------------------------------------------

export interface SnapHint {
  axis: 'x' | 'y';
  position: number;
  kind: 'centre' | 'edge' | 'intersection';
  delta: number;
}

/**
 * Snap candidates for a moving bounds rect against other nodes + artboards:
 * centre/edge alignment within `threshold`, plus intersection points of
 * other objects' centre lines.
 */
export function transformSnapHints(
  doc: VectorDocument,
  moving: Rect,
  excludeIds: string[],
  threshold = 4,
): SnapHint[] {
  const exclude = new Set(excludeIds);
  const lines: { axis: 'x' | 'y'; position: number; kind: SnapHint['kind'] }[] = [];
  const addRect = (r: Rect) => {
    lines.push(
      { axis: 'x', position: r.x, kind: 'edge' },
      { axis: 'x', position: r.x + r.width / 2, kind: 'centre' },
      { axis: 'x', position: r.x + r.width, kind: 'edge' },
      { axis: 'y', position: r.y, kind: 'edge' },
      { axis: 'y', position: r.y + r.height / 2, kind: 'centre' },
      { axis: 'y', position: r.y + r.height, kind: 'edge' },
    );
  };
  for (const node of doc.nodes) if (!exclude.has(node.id)) addRect(nodeBounds(node));
  for (const board of doc.artboards) addRect(board);
  const probes = {
    x: [moving.x, moving.x + moving.width / 2, moving.x + moving.width],
    y: [moving.y, moving.y + moving.height / 2, moving.y + moving.height],
  };
  const hints: SnapHint[] = [];
  for (const line of lines) {
    for (const probe of probes[line.axis]) {
      const delta = line.position - probe;
      if (Math.abs(delta) <= threshold)
        hints.push({ axis: line.axis, position: line.position, kind: line.kind, delta });
    }
  }
  // Intersection of an x centre line with a y centre line counts double.
  const xs = new Set(
    lines.filter((l) => l.axis === 'x' && l.kind === 'centre').map((l) => l.position),
  );
  const ys = new Set(
    lines.filter((l) => l.axis === 'y' && l.kind === 'centre').map((l) => l.position),
  );
  for (const hint of hints)
    if (
      hint.kind === 'centre' &&
      (hint.axis === 'x'
        ? ys.size > 0 && xs.has(hint.position)
        : xs.size > 0 && ys.has(hint.position))
    )
      hint.kind = 'intersection';
  return hints.sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
}

// --- Blend spine editing ------------------------------------------------------

export type SpineEdit =
  | { kind: 'move-point'; index: number; to: Vec }
  | { kind: 'add-point'; at: Vec }
  | { kind: 'delete-point'; index: number }
  | { kind: 'set'; spine: Subpath[] };

export function editBlendSpine(spec: BlendSpec, edit: SpineEdit): BlendSpec {
  const anchors = spec.spine?.[0]?.anchors ?? [];
  switch (edit.kind) {
    case 'set':
      return { ...spec, spine: edit.spine };
    case 'move-point':
      return {
        ...spec,
        spine: [
          {
            closed: false,
            anchors: anchors.map((a, i) => (i === edit.index ? { ...a, point: edit.to } : a)),
          },
        ],
      };
    case 'add-point': {
      // Insert at the nearest segment so spine order stays along the path.
      let best = anchors.length;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i + 1 < anchors.length; i++) {
        const mid = {
          x: (anchors[i].point.x + anchors[i + 1].point.x) / 2,
          y: (anchors[i].point.y + anchors[i + 1].point.y) / 2,
        };
        const dist = Math.hypot(mid.x - edit.at.x, mid.y - edit.at.y);
        if (dist < bestDist) {
          bestDist = dist;
          best = i + 1;
        }
      }
      const next = [...anchors];
      next.splice(best, 0, { point: edit.at });
      return { ...spec, spine: [{ closed: false, anchors: next }] };
    }
    case 'delete-point':
      return {
        ...spec,
        spine: [{ closed: false, anchors: anchors.filter((_, i) => i !== edit.index) }],
      };
  }
}

// --- Repeat on-canvas control geometry ----------------------------------------

export interface RepeatHandle {
  id: string;
  role: 'count' | 'radius' | 'angle' | 'spacing-x' | 'spacing-y' | 'axis' | 'offset';
  point: Vec;
  value: number;
}

/** Handle positions a canvas overlay draws for a repeat group. */
export function repeatHandles(spec: RepeatSpec, bounds: Rect): RepeatHandle[] {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  switch (spec.mode) {
    case 'radial': {
      const radius = spec.radius || Math.max(bounds.width, bounds.height);
      const a = ((spec.angle - 90) * Math.PI) / 180;
      return [
        {
          id: 'radius',
          role: 'radius',
          point: { x: centre.x + radius, y: centre.y },
          value: radius,
        },
        {
          id: 'angle',
          role: 'angle',
          point: { x: centre.x + radius * Math.cos(a), y: centre.y + radius * Math.sin(a) },
          value: spec.angle,
        },
        { id: 'count', role: 'count', point: { x: centre.x, y: bounds.y - 16 }, value: spec.count },
      ];
    }
    case 'grid':
      return [
        {
          id: 'spacing-x',
          role: 'spacing-x',
          point: { x: bounds.x + bounds.width + spec.spacingX, y: centre.y },
          value: spec.spacingX,
        },
        {
          id: 'spacing-y',
          role: 'spacing-y',
          point: { x: centre.x, y: bounds.y + bounds.height + spec.spacingY },
          value: spec.spacingY,
        },
      ];
    case 'mirror': {
      const a = (spec.angle * Math.PI) / 180;
      const axisPoint = {
        x: centre.x + spec.mirrorOffset * Math.cos(a + Math.PI / 2),
        y: centre.y + spec.mirrorOffset * Math.sin(a + Math.PI / 2),
      };
      return [
        { id: 'axis', role: 'axis', point: axisPoint, value: spec.angle },
        {
          id: 'offset',
          role: 'offset',
          point: { x: axisPoint.x + 24 * Math.cos(a), y: axisPoint.y + 24 * Math.sin(a) },
          value: spec.mirrorOffset,
        },
      ];
    }
  }
}

/** Dragging a repeat handle back to a spec patch. */
export function repeatHandleDrag(
  spec: RepeatSpec,
  bounds: Rect,
  handleId: string,
  to: Vec,
): Partial<RepeatSpec> {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  switch (handleId) {
    case 'radius':
      return { radius: Math.max(0, Math.hypot(to.x - centre.x, to.y - centre.y)) };
    case 'angle':
      return {
        angle: ((Math.atan2(to.y - centre.y, to.x - centre.x) * 180) / Math.PI + 90 + 360) % 360,
      };
    case 'spacing-x':
      return { spacingX: Math.max(0, to.x - (bounds.x + bounds.width)) };
    case 'spacing-y':
      return { spacingY: Math.max(0, to.y - (bounds.y + bounds.height)) };
    case 'offset': {
      const a = (spec.angle * Math.PI) / 180;
      const normal = { x: Math.cos(a + Math.PI / 2), y: Math.sin(a + Math.PI / 2) };
      return { mirrorOffset: (to.x - centre.x) * normal.x + (to.y - centre.y) * normal.y };
    }
    case 'axis':
      return { angle: (Math.atan2(to.y - centre.y, to.x - centre.x) * 180) / Math.PI };
    default:
      return {};
  }
}

// --- Puppet pin depth ----------------------------------------------------------

export interface PuppetPin {
  from: Vec;
  to: Vec;
  depth?: number | undefined;
}

/** Pins sorted back-to-front for overlap rendering; depth defaults to order. */
export function puppetPinOrder(pins: PuppetPin[]): number[] {
  return pins
    .map((pin, index) => ({ index, depth: pin.depth ?? index }))
    .sort((a, b) => a.depth - b.depth)
    .map((entry) => entry.index);
}

export function setPuppetPinDepth(pins: PuppetPin[], index: number, depth: number): PuppetPin[] {
  return pins.map((pin, i) => (i === index ? { ...pin, depth } : pin));
}

export type { Matrix };
export { identityMatrix, newId };
export const matrixPoint = applyMatrix;
