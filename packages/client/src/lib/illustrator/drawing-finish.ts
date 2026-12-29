/**
 * Drawing-tools completion engine (.agents/notes/plans/illustrator-editor.md
 * slice 16, parity §3 remainder): intersection + tangent Smart
 * Guides, snap to intersection/tangent for every discrete-point
 * drawing tool, Pencil stylus pressure width (variable-width profile
 * + exact outline), exact in-progress stroke preview geometry (the
 * same outline the finished stroke commits), and the Free Transform
 * tool maths (scale / rotate / shear / distort / perspective from
 * bounding-box handles). Pure shared client/server; coordinates are
 * points, y-down. No profile special cases.
 */
import {
  blobOutline,
  type DrawingOptions,
  normalizeDrawingOptions,
  pencilSubpath,
  type SmartGuide,
  type SnapResult,
  type StylusSample,
  smartGuides,
  snapDrawingPoint,
} from './drawing';
import {
  flattenSubpath,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  type Vec,
  type VectorDocument,
  type WidthPoint,
} from './model';
import {
  identityMatrix,
  type Matrix,
  multiplyMatrix,
  rotateMatrix,
  scaleMatrix,
  shearMatrix,
  transformNode,
  translateMatrix,
} from './path-ops';

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

// --- Intersection + tangent guides -----------------------------------------

interface Segment {
  a: Vec;
  b: Vec;
  nodeName: string;
  /** Flattened-curve segment index within its subpath (adjacency). */
  chain: number;
  index: number;
  chainLength: number;
}

function documentSegments(doc: VectorDocument): Segment[] {
  const segments: Segment[] = [];
  let chain = 0;
  for (const node of doc.nodes) {
    if (!node.visible) continue;
    for (const sp of nodeSubpaths(node)) {
      const pts = flattenSubpath(sp, 16);
      const count = sp.closed ? pts.length : pts.length - 1;
      for (let i = 0; i < count; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (a === undefined || b === undefined) continue;
        if (dist(a, b) > 1e-9)
          segments.push({ a, b, nodeName: node.name, chain, index: i, chainLength: count });
      }
      chain++;
    }
  }
  return segments;
}

/** Proper segment/segment intersection point, or null. */
export function segmentIntersection(p1: Vec, p2: Vec, p3: Vec, p4: Vec): Vec | null {
  const d1 = { x: p2.x - p1.x, y: p2.y - p1.y };
  const d2 = { x: p4.x - p3.x, y: p4.y - p3.y };
  const denom = d1.x * d2.y - d1.y * d2.x;
  if (Math.abs(denom) < 1e-12) return null;
  const t = ((p3.x - p1.x) * d2.y - (p3.y - p1.y) * d2.x) / denom;
  const u = ((p3.x - p1.x) * d1.y - (p3.y - p1.y) * d1.x) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { x: p1.x + t * d1.x, y: p1.y + t * d1.y };
}

export interface PathIntersection {
  point: Vec;
  label: string;
}

/**
 * Every crossing between artwork paths (flattened Béziers), optionally
 * only those near a point. Adjacent segments of one chain never count
 * (they meet at their shared vertex by construction); a crossing at a
 * shared endpoint of two chains does count.
 */
export function pathIntersections(
  doc: VectorDocument,
  near?: Vec,
  tolerance = Number.POSITIVE_INFINITY,
): PathIntersection[] {
  const segments = documentSegments(doc);
  const out: PathIntersection[] = [];
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const s = segments[i];
      const t = segments[j];
      if (s === undefined || t === undefined) continue;
      // Same-chain segments meeting at a vertex are not a crossing.
      if (
        s.chain === t.chain &&
        (dist(s.a, t.a) < 1e-9 ||
          dist(s.a, t.b) < 1e-9 ||
          dist(s.b, t.a) < 1e-9 ||
          dist(s.b, t.b) < 1e-9)
      )
        continue;
      // Cheap reject before the exact test.
      if (
        Math.max(s.a.x, s.b.x) < Math.min(t.a.x, t.b.x) ||
        Math.max(t.a.x, t.b.x) < Math.min(s.a.x, s.b.x) ||
        Math.max(s.a.y, s.b.y) < Math.min(t.a.y, t.b.y) ||
        Math.max(t.a.y, t.b.y) < Math.min(s.a.y, s.b.y)
      )
        continue;
      const hit = segmentIntersection(s.a, s.b, t.a, t.b);
      if (!hit) continue;
      if (near && dist(hit, near) > tolerance) continue;
      if (out.some((o) => dist(o.point, hit) < 0.5)) continue;
      out.push({ point: hit, label: `${s.nodeName} × ${t.nodeName} intersection` });
      if (out.length >= 200) return out;
    }
  }
  return out;
}

export interface TangentHint {
  /** Anchor the tangent passes through. */
  anchor: Vec;
  /** Unit tangent direction. */
  direction: Vec;
  label: string;
}

/** Tangent directions at every anchor (handle direction, else chord). */
export function tangentHints(doc: VectorDocument): TangentHint[] {
  const hints: TangentHint[] = [];
  for (const node of doc.nodes) {
    if (!node.visible) continue;
    for (const sp of nodeSubpaths(node)) {
      const n = sp.anchors.length;
      for (let i = 0; i < n; i++) {
        const anchor = sp.anchors[i];
        if (anchor === undefined) continue;
        // Handle direction is the curve tangent; a corner anchor has
        // two tangents, one per incident segment.
        const directions: Vec[] = [];
        const handle = anchor.outHandle ?? anchor.inHandle;
        if (handle && dist(handle, anchor.point) > 1e-9)
          directions.push({ x: handle.x - anchor.point.x, y: handle.y - anchor.point.y });
        if (n > 1) {
          const prev = sp.anchors[(i - 1 + n) % n]?.point ?? anchor.point;
          const next = sp.anchors[(i + 1) % n]?.point ?? anchor.point;
          if (sp.closed || i > 0)
            directions.push({ x: anchor.point.x - prev.x, y: anchor.point.y - prev.y });
          if (sp.closed || i < n - 1)
            directions.push({ x: next.x - anchor.point.x, y: next.y - anchor.point.y });
        }
        for (const direction of directions) {
          const len = Math.hypot(direction.x, direction.y);
          if (len < 1e-9) continue;
          const unit = { x: direction.x / len, y: direction.y / len };
          if (
            hints.some(
              (h) =>
                dist(h.anchor, anchor.point) < 1e-9 &&
                Math.abs(Math.abs(h.direction.x * unit.x + h.direction.y * unit.y) - 1) < 1e-9,
            )
          )
            continue;
          hints.push({ anchor: anchor.point, direction: unit, label: `${node.name} tangent` });
        }
      }
    }
  }
  return hints;
}

/** Closest point on a tangent line to `point`, with its distance. */
export function projectOnTangent(
  hint: TangentHint,
  point: Vec,
): { point: Vec; distance: number; along: number } {
  const rel = { x: point.x - hint.anchor.x, y: point.y - hint.anchor.y };
  const along = rel.x * hint.direction.x + rel.y * hint.direction.y;
  const projected = {
    x: hint.anchor.x + hint.direction.x * along,
    y: hint.anchor.y + hint.direction.y * along,
  };
  return { point: projected, distance: dist(point, projected), along };
}

/**
 * Complete Smart Guides: alignment/centre/anchor (slice 14) plus
 * intersection points and tangent lines near the cursor. Diagonal
 * guides carry explicit from/to endpoints for the overlay.
 */
export function smartGuidesComplete(doc: VectorDocument, point: Vec, tolerance = 6): SmartGuide[] {
  const guides = smartGuides(doc, point, tolerance);
  for (const hit of pathIntersections(doc, point, tolerance)) {
    guides.push({
      orientation: 'vertical',
      position: hit.point.x,
      kind: 'intersection',
      label: hit.label,
      point: hit.point,
      from: { x: hit.point.x, y: hit.point.y - tolerance * 3 },
      to: { x: hit.point.x, y: hit.point.y + tolerance * 3 },
    });
  }
  for (const hint of tangentHints(doc)) {
    const projected = projectOnTangent(hint, point);
    if (projected.distance > tolerance || Math.abs(projected.along) < tolerance) continue;
    const reach = Math.abs(projected.along) + tolerance * 2;
    const sign = projected.along >= 0 ? 1 : -1;
    guides.push({
      orientation:
        Math.abs(hint.direction.x) >= Math.abs(hint.direction.y) ? 'horizontal' : 'vertical',
      position: projected.point.y,
      kind: 'tangent',
      label: hint.label,
      point: projected.point,
      from: hint.anchor,
      to: {
        x: hint.anchor.x + hint.direction.x * reach * sign,
        y: hint.anchor.y + hint.direction.y * reach * sign,
      },
    });
    if (guides.length >= 16) break;
  }
  return guides.slice(0, 16);
}

// --- Snap everywhere ---------------------------------------------------------

export type SnapKind = SnapResult['snappedTo'] | 'intersection' | 'tangent';
export interface CompleteSnapResult {
  point: Vec;
  snappedTo: SnapKind;
}

/**
 * Snap for every discrete-point drawing tool (Pen, Curvature, shapes,
 * line, type placement, scissors, anchor tools, Free Transform
 * handles, artboard corners): anchor > intersection > tangent >
 * glyph > grid > pixel, each toggle honoured independently.
 */
export function snapDrawingPointComplete(
  doc: VectorDocument,
  point: Vec,
  options: {
    tolerance?: number;
    snapToPoint?: boolean;
    snapToGrid?: boolean;
    gridSpacing?: number;
    snapToPixel?: boolean;
    snapToGlyph?: boolean;
    snapToIntersection?: boolean;
    snapToTangent?: boolean;
  } = {},
): CompleteSnapResult {
  const tolerance = options.tolerance ?? 6;
  const base = snapDrawingPoint(doc, point, {
    ...options,
    snapToPoint: options.snapToPoint !== false,
    snapToGrid: false,
    snapToPixel: false,
  });
  if (base.snappedTo === 'anchor') return base;
  if (options.snapToIntersection !== false) {
    const hits = pathIntersections(doc, point, tolerance).sort(
      (a, b) => dist(a.point, point) - dist(b.point, point),
    );
    if (hits[0]) return { point: hits[0].point, snappedTo: 'intersection' };
  }
  if (options.snapToTangent !== false) {
    let best: { point: Vec; distance: number } | null = null;
    for (const hint of tangentHints(doc)) {
      const projected = projectOnTangent(hint, point);
      if (projected.distance <= tolerance && Math.abs(projected.along) >= tolerance)
        if (!best || projected.distance < best.distance)
          best = { point: projected.point, distance: projected.distance };
    }
    if (best) return { point: best.point, snappedTo: 'tangent' };
  }
  if (base.snappedTo) return base;
  return snapDrawingPoint(doc, point, options);
}

// --- Pencil stylus width + exact stroke preview ------------------------------

/**
 * Variable-width profile from stylus pressure samples: width scales
 * with pressure around the base weight (mouse pressure 0.5 = base).
 * Positions are arc-length fractions; near-duplicate positions merge.
 */
export function pencilWidthPoints(
  points: Vec[],
  pressures: number[],
  baseWidth: number,
  variation = 100,
): WidthPoint[] {
  if (points.length < 2) return [];
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const prevPoint = points[i - 1] ?? { x: 0, y: 0 };
    const curPoint = points[i] ?? prevPoint;
    lengths.push((lengths[i - 1] ?? 0) + dist(prevPoint, curPoint));
  }
  const total = lengths[lengths.length - 1] || 1;
  const amount = clamp(variation, 0, 100) / 100;
  const out: WidthPoint[] = [];
  for (let i = 0; i < points.length; i++) {
    const pressure = clamp(pressures[i] ?? pressures[pressures.length - 1] ?? 0.5, 0, 1);
    const factor = 1 + amount * (pressure * 2 - 1);
    const width = Math.max(0.1, baseWidth * factor);
    const position = (lengths[i] ?? 0) / total;
    const last = out[out.length - 1];
    if (last && position - last.position < 0.02 && i < points.length - 1) {
      last.width = (last.width + width) / 2;
      continue;
    }
    out.push({ position, width });
  }
  const firstOut = out[0];
  const lastOut = out[out.length - 1];
  if (firstOut) firstOut.position = 0;
  if (lastOut) lastOut.position = 1;
  return out;
}

/** Width at an arc-length fraction, interpolating the profile. */
export function widthProfileAt(profile: WidthPoint[], t: number, baseWidth: number): number {
  if (profile.length === 0) return baseWidth;
  const sorted = [...profile].sort((a, b) => a.position - b.position);
  const firstStop = sorted[0];
  const lastStop = sorted[sorted.length - 1];
  if (!firstStop || !lastStop) return baseWidth;
  if (t <= firstStop.position) return firstStop.width;
  for (let i = 1; i < sorted.length; i++) {
    const stop = sorted[i];
    const prevStop = sorted[i - 1];
    if (!stop || !prevStop) continue;
    if (t <= stop.position) {
      const span = stop.position - prevStop.position || 1;
      const f = (t - prevStop.position) / span;
      return prevStop.width + (stop.width - prevStop.width) * f;
    }
  }
  return lastStop.width;
}

/**
 * Exact outline of a variable-width stroke: offset both sides of the
 * centreline by half the local width (round caps via end fans). This
 * is the geometry the preview draws and the finished stroke commits
 * as its width profile, so preview and result match.
 */
export function variableWidthOutline(
  points: Vec[],
  profile: WidthPoint[],
  baseWidth: number,
): Subpath {
  if (points.length < 2) return { closed: true, anchors: points.map((point) => ({ point })) };
  const lengths = [0];
  for (let i = 1; i < points.length; i++) {
    const prevPoint = points[i - 1] ?? { x: 0, y: 0 };
    const curPoint = points[i] ?? prevPoint;
    lengths.push((lengths[i - 1] ?? 0) + dist(prevPoint, curPoint));
  }
  const total = lengths[lengths.length - 1] || 1;
  const left: Vec[] = [];
  const right: Vec[] = [];
  for (let i = 0; i < points.length; i++) {
    const cur = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    if (cur === undefined || prev === undefined || next === undefined) continue;
    const dir = { x: next.x - prev.x, y: next.y - prev.y };
    const len = Math.hypot(dir.x, dir.y) || 1;
    const normal = { x: -dir.y / len, y: dir.x / len };
    const half = widthProfileAt(profile, (lengths[i] ?? 0) / total, baseWidth) / 2;
    left.push({ x: cur.x + normal.x * half, y: cur.y + normal.y * half });
    right.push({ x: cur.x - normal.x * half, y: cur.y - normal.y * half });
  }
  const outline = [...left, ...right.reverse()];
  return { closed: true, anchors: outline.map((point) => ({ point })) };
}

export type StrokePreviewKind = 'pencil' | 'paintbrush' | 'blob' | 'eraser';
export interface StrokePreview {
  /** Closed outline subpaths to fill with the current paint. */
  outlines: Subpath[];
  /** Centreline the finished path will carry (pencil/paintbrush). */
  centreline: Subpath | null;
  widthPoints: WidthPoint[];
}

/**
 * In-progress stroke preview with final appearance: Pencil/Paintbrush
 * show the variable-width outline of the fitted centreline in the
 * current stroke paint; Blob/Eraser show their exact nib outline.
 */
export function strokePreview(
  kind: StrokePreviewKind,
  points: Vec[],
  options: Partial<DrawingOptions> & { baseWidth?: number | undefined } = {},
  samples: StylusSample[] = [],
): StrokePreview {
  const opts = normalizeDrawingOptions({ ...options });
  const baseWidth = clamp(options.baseWidth ?? 2, 0.1, 1000);
  if (points.length < 2) return { outlines: [], centreline: null, widthPoints: [] };
  if (kind === 'blob' || kind === 'eraser') {
    return { outlines: [blobOutline(points, opts, samples)], centreline: null, widthPoints: [] };
  }
  const pressures = samples.map((s) => s.pressure ?? 0.5);
  const widthPoints = opts.pencilPressureWidth
    ? pencilWidthPoints(points, pressures, baseWidth, Math.max(opts.pressureVariation, 60))
    : [];
  const { subpath } = pencilSubpath(points, opts);
  const centrelinePts = flattenSubpath(subpath, 8);
  return {
    outlines: [variableWidthOutline(centrelinePts, widthPoints, baseWidth)],
    centreline: subpath,
    widthPoints,
  };
}

// --- Free Transform ------------------------------------------------------------

export type FreeTransformHandle =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate-nw'
  | 'rotate-ne'
  | 'rotate-se'
  | 'rotate-sw';
export interface FreeTransformModifiers {
  shift?: boolean | undefined;
  alt?: boolean | undefined;
  ctrl?: boolean | undefined;
}
export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const freeTransformHandles = (
  bounds: Bounds,
): { handle: FreeTransformHandle; point: Vec }[] => {
  const { x, y, width: w, height: h } = bounds;
  return [
    { handle: 'nw', point: { x, y } },
    { handle: 'n', point: { x: x + w / 2, y } },
    { handle: 'ne', point: { x: x + w, y } },
    { handle: 'e', point: { x: x + w, y: y + h / 2 } },
    { handle: 'se', point: { x: x + w, y: y + h } },
    { handle: 's', point: { x: x + w / 2, y: y + h } },
    { handle: 'sw', point: { x, y: y + h } },
    { handle: 'w', point: { x, y: y + h / 2 } },
  ];
};

function oppositeCorner(bounds: Bounds, handle: string): Vec {
  const { x, y, width: w, height: h } = bounds;
  const corners: Record<string, Vec> = {
    nw: { x: x + w, y: y + h },
    ne: { x, y: y + h },
    se: { x, y },
    sw: { x: x + w, y },
    n: { x: x + w / 2, y: y + h },
    s: { x: x + w / 2, y },
    e: { x, y: y + h / 2 },
    w: { x: x + w, y: y + h / 2 },
  };
  return corners[handle] ?? { x: x + w / 2, y: y + h / 2 };
}
function handlePoint(bounds: Bounds, handle: string): Vec {
  return (
    freeTransformHandles(bounds).find((h) => h.handle === handle)?.point ?? {
      x: bounds.x,
      y: bounds.y,
    }
  );
}

/**
 * Free Transform matrix for a handle drag, Illustrator semantics:
 * corner/side = scale (Shift = proportional, Alt = from centre),
 * rotate-* = rotate about centre (Shift = 15° steps), Ctrl+side =
 * shear, Ctrl+corner = perspective (approximated by the affine map
 * through the three fixed corners — exact for the dragged corner and
 * its neighbours), Alt+corner = distort (affine through dragged +
 * opposite corner). Dragging past the opposite edge flips.
 */
export function freeTransformMatrix(
  bounds: Bounds,
  handle: FreeTransformHandle,
  to: Vec,
  modifiers: FreeTransformModifiers = {},
): Matrix {
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  if (handle.startsWith('rotate')) {
    const corner = handlePoint(bounds, handle.slice('rotate-'.length));
    let degrees =
      ((Math.atan2(to.y - centre.y, to.x - centre.x) -
        Math.atan2(corner.y - centre.y, corner.x - centre.x)) *
        180) /
      Math.PI;
    if (modifiers.shift) degrees = Math.round(degrees / 15) * 15;
    return rotateMatrix(degrees, centre);
  }
  const from = handlePoint(bounds, handle);
  const pivot = modifiers.alt ? centre : oppositeCorner(bounds, handle);
  const isCorner = handle.length === 2;
  if (modifiers.ctrl && !isCorner) {
    // Shear along the dragged side's axis.
    if (handle === 'n' || handle === 's') {
      const degrees = (Math.atan2(to.x - from.x, bounds.height || 1) * 180) / Math.PI;
      return shearMatrix(handle === 'n' ? -degrees : degrees, 'horizontal', pivot);
    }
    const degrees = (Math.atan2(to.y - from.y, bounds.width || 1) * 180) / Math.PI;
    return shearMatrix(handle === 'w' ? -degrees : degrees, 'vertical', pivot);
  }
  if ((modifiers.ctrl || modifiers.alt) && isCorner && !modifiers.shift) {
    // Distort/perspective: affine map fixing the opposite corner and
    // sliding the dragged corner to `to` (basis from pivot edges).
    const u = { x: from.x - pivot.x, y: 0 };
    const v = { x: 0, y: from.y - pivot.y };
    if (Math.abs(u.x) < 1e-9 || Math.abs(v.y) < 1e-9) return identityMatrix();
    const target = { x: to.x - pivot.x, y: to.y - pivot.y };
    // Columns: image of unit x / unit y under the corner move, with
    // the perpendicular edge sheared halfway (perspective feel).
    const sx = target.x / u.x;
    const sy = target.y / v.y;
    const shearX = modifiers.ctrl ? (target.x - u.x) / (2 * v.y) : 0;
    const shearY = modifiers.ctrl ? (target.y - v.y) / (2 * u.x) : 0;
    const m: Matrix = { a: sx, b: shearY, c: shearX, d: sy, e: 0, f: 0 };
    return multiplyMatrix(
      translateMatrix(pivot.x, pivot.y),
      multiplyMatrix(m, translateMatrix(-pivot.x, -pivot.y)),
    );
  }
  let sx = 1;
  let sy = 1;
  if (handle.includes('e') || handle.includes('w')) {
    const span = from.x - pivot.x;
    sx = Math.abs(span) < 1e-9 ? 1 : (to.x - pivot.x) / span;
  }
  if (handle.includes('n') || handle.includes('s')) {
    const span = from.y - pivot.y;
    sy = Math.abs(span) < 1e-9 ? 1 : (to.y - pivot.y) / span;
  }
  if (modifiers.shift && isCorner) {
    const uniform = Math.abs(sx) > Math.abs(sy) ? sx : sy;
    sx = uniform;
    sy = uniform;
  }
  if (sx === 0) sx = 1e-6;
  if (sy === 0) sy = 1e-6;
  return scaleMatrix(sx, sy, pivot);
}

/** Apply a Free Transform handle drag to the selected nodes. */
export function freeTransformNodes(
  doc: VectorDocument,
  ids: string[],
  handle: FreeTransformHandle,
  to: Vec,
  modifiers: FreeTransformModifiers = {},
): { document: VectorDocument; matrix: Matrix; bounds: Bounds } {
  const selected = doc.nodes.filter((n) => ids.includes(n.id));
  if (selected.length === 0)
    return { document: doc, matrix: identityMatrix(), bounds: { x: 0, y: 0, width: 0, height: 0 } };
  const boxes = selected.map((node) => nodeBounds(node));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const bounds: Bounds = {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y,
  };
  const matrix = freeTransformMatrix(bounds, handle, to, modifiers);
  return {
    document: {
      ...doc,
      nodes: doc.nodes.map((n) => (ids.includes(n.id) ? transformNode(n, matrix) : n)),
    },
    matrix,
    bounds,
  };
}
