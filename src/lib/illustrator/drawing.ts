/**
 * Drawing tools engine (docs/plans/illustrator-editor.md slice 14,
 * parity §3): Pen, Add/Delete Anchor Point, Anchor Point, Curvature,
 * Pencil, Smooth, Path Eraser, Join, Knife, Blob Brush, Eraser,
 * drawing modes, snap/smart-guide/constrain helpers and stylus nib
 * maths. Pure shared client/server: the panel uses these for latency,
 * the server router wraps them as MCP tools. Coordinates are points,
 * y-down. No profile special cases: every tool is general artwork
 * editing over the shared document model.
 */
import {
  type Anchor,
  flattenSubpath,
  newId,
  nodeBounds,
  nodeSubpaths,
  type Subpath,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import { fitAnchors, joinNodes, simplifyPolyline, splitSegment } from './path-ops';
import { constrainAngle } from './shapes';

const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Vec, b: Vec, t: number): Vec => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
const clamp = (v: number, lo: number, hi: number) =>
  Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo;

// --- Options ---------------------------------------------------------------

export interface DrawingOptions {
  /** Pencil/Blob fidelity 0 (smooth) .. 100 (accurate). */
  fidelity: number;
  /** Pencil/Blob smoothness 0 .. 100. */
  smoothness: number;
  pencilFillNew: boolean;
  pencilKeepSelected: boolean;
  pencilEditSelected: boolean;
  /** Edit-selected range in points. */
  pencilEditRange: number;
  smoothFidelity: number;
  smoothPrecision: number;
  /** Brush diameter in points (Smooth/Path Eraser/Join/Blob/Eraser). */
  brushSize: number;
  brushAngle: number;
  /** Nib roundness 0..100 (100 = circular). */
  brushRoundness: number;
  pressureVariation: number;
  rubberBand: boolean;
  preciseCursor: boolean;
  constrainAngle: number;
  snapToPoint: boolean;
  snapToGlyph: boolean;
  snapToIntersection: boolean;
  snapToTangent: boolean;
  /** Pencil stroke width follows stylus pressure (variable-width profile). */
  pencilPressureWidth: boolean;
  smartGuides: boolean;
}
export const defaultDrawingOptions = (): DrawingOptions => ({
  fidelity: 50,
  smoothness: 50,
  pencilFillNew: false,
  pencilKeepSelected: true,
  pencilEditSelected: true,
  pencilEditRange: 12,
  smoothFidelity: 50,
  smoothPrecision: 50,
  brushSize: 24,
  brushAngle: 0,
  brushRoundness: 100,
  pressureVariation: 0,
  rubberBand: true,
  preciseCursor: false,
  constrainAngle: 0,
  snapToPoint: true,
  snapToGlyph: false,
  snapToIntersection: true,
  snapToTangent: true,
  pencilPressureWidth: true,
  smartGuides: true,
});
/** Junk-tolerant options normalisation (persisted panel state). */
export function normalizeDrawingOptions(raw: unknown): DrawingOptions {
  const base = defaultDrawingOptions();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Record<string, unknown>;
  const num = (key: keyof DrawingOptions, lo: number, hi: number) =>
    typeof r[key] === 'number' ? clamp(r[key] as number, lo, hi) : (base[key] as number);
  const bool = (key: keyof DrawingOptions) =>
    typeof r[key] === 'boolean' ? (r[key] as boolean) : (base[key] as boolean);
  return {
    fidelity: num('fidelity', 0, 100),
    smoothness: num('smoothness', 0, 100),
    pencilFillNew: bool('pencilFillNew'),
    pencilKeepSelected: bool('pencilKeepSelected'),
    pencilEditSelected: bool('pencilEditSelected'),
    pencilEditRange: num('pencilEditRange', 1, 200),
    smoothFidelity: num('smoothFidelity', 0, 100),
    smoothPrecision: num('smoothPrecision', 0, 100),
    brushSize: num('brushSize', 1, 1000),
    brushAngle: num('brushAngle', -180, 180),
    brushRoundness: num('brushRoundness', 0, 100),
    pressureVariation: num('pressureVariation', 0, 100),
    rubberBand: bool('rubberBand'),
    preciseCursor: bool('preciseCursor'),
    constrainAngle: num('constrainAngle', -180, 180),
    snapToPoint: bool('snapToPoint'),
    snapToGlyph: bool('snapToGlyph'),
    snapToIntersection: bool('snapToIntersection'),
    snapToTangent: bool('snapToTangent'),
    pencilPressureWidth: bool('pencilPressureWidth'),
    smartGuides: bool('smartGuides'),
  };
}

/** RDP for a closed ring: split at the farthest point so chains simplify. */
function simplifyClosedRing(points: Vec[], tolerance: number): Vec[] {
  if (points.length < 4) return points;
  let far = 0;
  let farD = -1;
  points.forEach((p, i) => {
    const d = dist(p, points[0]);
    if (d > farD) {
      farD = d;
      far = i;
    }
  });
  const a = simplifyPolyline(points.slice(0, far + 1), tolerance);
  const b = simplifyPolyline([...points.slice(far), points[0]], tolerance);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

// --- Pen -------------------------------------------------------------------

export interface PenAnchorInput {
  point: Vec;
  /** Drag vector from the anchor; absent/short = corner anchor. */
  handle?: Vec | undefined;
  /** Alt while dragging: break handle symmetry (corner with one handle). */
  breakHandles?: boolean | undefined;
}
/** One pen anchor from a click (corner) or click-drag (smooth). */
export function penAnchor(input: PenAnchorInput): Anchor {
  const h = input.handle;
  if (!h || Math.hypot(h.x, h.y) < 1) return { point: input.point };
  const out = { x: input.point.x + h.x, y: input.point.y + h.y };
  if (input.breakHandles) return { point: input.point, outHandle: out };
  return {
    point: input.point,
    smooth: true,
    inHandle: { x: input.point.x - h.x, y: input.point.y - h.y },
    outHandle: out,
  };
}
export function buildPenSubpath(inputs: PenAnchorInput[], closed = false): Subpath {
  return { closed, anchors: inputs.map(penAnchor) };
}
/** Nearest open-path endpoint within tolerance (Pen continue target). */
export function findOpenEndpoint(
  doc: VectorDocument,
  point: Vec,
  tolerance: number,
): { nodeId: string; subpathIndex: number; atStart: boolean; point: Vec } | null {
  let best: {
    nodeId: string;
    subpathIndex: number;
    atStart: boolean;
    point: Vec;
    d: number;
  } | null = null;
  for (const node of doc.nodes) {
    if (node.kind !== 'path' || !node.visible || node.locked) continue;
    node.subpaths.forEach((sp, subpathIndex) => {
      if (sp.closed || sp.anchors.length === 0) return;
      const ends = [
        { atStart: true, point: sp.anchors[0].point },
        { atStart: false, point: sp.anchors[sp.anchors.length - 1].point },
      ];
      for (const end of ends) {
        const d = dist(point, end.point);
        if (d <= tolerance && (!best || d < best.d))
          best = { nodeId: node.id, subpathIndex, ...end, d };
      }
    });
  }
  const found = best as unknown as {
    nodeId: string;
    subpathIndex: number;
    atStart: boolean;
    point: Vec;
    d: number;
  } | null;
  return found
    ? {
        nodeId: found.nodeId,
        subpathIndex: found.subpathIndex,
        atStart: found.atStart,
        point: found.point,
      }
    : null;
}
/**
 * Continue an existing open path from one endpoint with new pen
 * anchors; closing on the far endpoint (within tolerance) closes it.
 */
export function continuePenPath(
  node: VectorNode,
  subpathIndex: number,
  atStart: boolean,
  inputs: PenAnchorInput[],
  closeTolerance = 6,
): VectorNode {
  if (node.kind !== 'path') return node;
  const subpaths = node.subpaths.map((sp, i) => {
    if (i !== subpathIndex || sp.closed) return sp;
    const added = inputs.map(penAnchor);
    let anchors = atStart
      ? [
          ...added.reverse().map((a) => ({
            ...a,
            inHandle: a.outHandle,
            outHandle: a.inHandle,
          })),
          ...sp.anchors,
        ]
      : [...sp.anchors, ...added];
    let closed = false;
    if (
      anchors.length > 2 &&
      dist(anchors[0].point, anchors[anchors.length - 1].point) <= closeTolerance
    ) {
      anchors = anchors.slice(0, -1);
      closed = true;
    }
    return { closed, anchors };
  });
  return { ...node, subpaths };
}
/**
 * Alt-click conversion: smooth → corner (handles dropped), corner
 * with a drag → broken handles, plain corner → smooth from neighbours.
 */
export function convertAnchor(
  anchor: Anchor,
  neighbours: { prev?: Vec | undefined; next?: Vec | undefined } = {},
  dragTo?: Vec,
): Anchor {
  if (dragTo && dist(dragTo, anchor.point) >= 1) {
    // Dragging a handle independently breaks symmetry.
    return { point: anchor.point, outHandle: dragTo, inHandle: anchor.inHandle };
  }
  if (anchor.smooth || anchor.inHandle || anchor.outHandle) return { point: anchor.point };
  const prev = neighbours.prev ?? anchor.point;
  const next = neighbours.next ?? anchor.point;
  const dx = (next.x - prev.x) / 6;
  const dy = (next.y - prev.y) / 6;
  if (Math.hypot(dx, dy) < 0.01) return { point: anchor.point };
  return {
    point: anchor.point,
    smooth: true,
    inHandle: { x: anchor.point.x - dx, y: anchor.point.y - dy },
    outHandle: { x: anchor.point.x + dx, y: anchor.point.y + dy },
  };
}

// --- Anchor point tools ----------------------------------------------------

export interface AnchorHit {
  subpathIndex: number;
  anchorIndex: number;
  point: Vec;
  distance: number;
}
export function nearestAnchor(
  subpaths: Subpath[],
  point: Vec,
  tolerance = Number.POSITIVE_INFINITY,
): AnchorHit | null {
  let best: AnchorHit | null = null;
  subpaths.forEach((sp, subpathIndex) => {
    sp.anchors.forEach((anchor, anchorIndex) => {
      const d = dist(point, anchor.point);
      if (d <= tolerance && (!best || d < best.distance))
        best = { subpathIndex, anchorIndex, point: anchor.point, distance: d };
    });
  });
  return best;
}
export interface SegmentHit {
  subpathIndex: number;
  segmentIndex: number;
  t: number;
  point: Vec;
  distance: number;
}
/** Nearest point on any segment (sampled cubic, then refined). */
export function nearestSegment(
  subpaths: Subpath[],
  point: Vec,
  tolerance = Number.POSITIVE_INFINITY,
): SegmentHit | null {
  let best: SegmentHit | null = null;
  subpaths.forEach((sp, subpathIndex) => {
    const n = sp.anchors.length;
    const segments = sp.closed ? n : n - 1;
    for (let s = 0; s < segments; s++) {
      const a = sp.anchors[s];
      const b = sp.anchors[(s + 1) % n];
      const flat = flattenSubpath({ closed: false, anchors: [a, b] }, 32);
      flat.forEach((p, i) => {
        const d = dist(point, p);
        if (d <= tolerance && (!best || d < best.distance))
          best = {
            subpathIndex,
            segmentIndex: s,
            t: flat.length > 1 ? i / (flat.length - 1) : 0,
            point: p,
            distance: d,
          };
      });
    }
  });
  return best;
}
const asPath = (node: VectorNode): Extract<VectorNode, { kind: 'path' }> | null =>
  node.kind === 'path'
    ? node
    : node.kind === 'shape'
      ? {
          kind: 'path',
          id: node.id,
          name: node.name,
          subpaths: nodeSubpaths(node),
          appearance: node.appearance,
          visible: node.visible,
          locked: node.locked,
          layerId: node.layerId,
        }
      : null;
/** Add Anchor Point: insert on the nearest segment, curve preserved. */
export function addAnchorAtPoint(node: VectorNode, point: Vec, tolerance = 12): VectorNode | null {
  const path = asPath(node);
  if (!path) return null;
  const hit = nearestSegment(path.subpaths, point, tolerance);
  if (!hit) return null;
  const subpaths = path.subpaths.map((sp, i) => {
    if (i !== hit.subpathIndex) return sp;
    const n = sp.anchors.length;
    const a = sp.anchors[hit.segmentIndex];
    const b = sp.anchors[(hit.segmentIndex + 1) % n];
    const split = splitSegment(a, b, clamp(hit.t, 0.02, 0.98));
    const anchors = [...sp.anchors];
    anchors[hit.segmentIndex] = split.a;
    if (hit.segmentIndex + 1 < n) anchors[hit.segmentIndex + 1] = split.b;
    else anchors[0] = { ...anchors[0], inHandle: split.b.inHandle };
    anchors.splice(hit.segmentIndex + 1, 0, split.mid);
    return { closed: sp.closed, anchors };
  });
  return { ...path, subpaths };
}
/** Delete Anchor Point: remove the nearest anchor, curve reshapes. */
export function deleteAnchorAtPoint(
  node: VectorNode,
  point: Vec,
  tolerance = 12,
): VectorNode | null {
  const path = asPath(node);
  if (!path) return null;
  const hit = nearestAnchor(path.subpaths, point, tolerance);
  if (!hit) return null;
  const subpaths = path.subpaths
    .map((sp, i) =>
      i === hit.subpathIndex
        ? { closed: sp.closed, anchors: sp.anchors.filter((_, j) => j !== hit.anchorIndex) }
        : sp,
    )
    .filter((sp) => sp.anchors.length >= 2);
  if (subpaths.length === 0) return null;
  return { ...path, subpaths };
}
/** Anchor Point tool: click converts corner↔smooth; drag sets a handle. */
export function convertAnchorAtPoint(
  node: VectorNode,
  point: Vec,
  dragTo?: Vec,
  tolerance = 12,
): VectorNode | null {
  const path = asPath(node);
  if (!path) return null;
  const hit = nearestAnchor(path.subpaths, point, tolerance);
  if (!hit) return null;
  const subpaths = path.subpaths.map((sp, i) => {
    if (i !== hit.subpathIndex) return sp;
    const n = sp.anchors.length;
    const prev = sp.anchors[(hit.anchorIndex - 1 + n) % n];
    const next = sp.anchors[(hit.anchorIndex + 1) % n];
    return {
      closed: sp.closed,
      anchors: sp.anchors.map((a, j) =>
        j === hit.anchorIndex
          ? convertAnchor(
              a,
              {
                prev: sp.closed || hit.anchorIndex > 0 ? prev.point : undefined,
                next: sp.closed || hit.anchorIndex < n - 1 ? next.point : undefined,
              },
              dragTo,
            )
          : a,
      ),
    };
  });
  return { ...path, subpaths };
}

// --- Curvature -------------------------------------------------------------

/** Curvature fit: smooth through every point except marked corners. */
export function curvatureSubpath(
  points: Vec[],
  cornerIndices: number[] = [],
  closed = false,
): Subpath {
  const corners = new Set(cornerIndices);
  const fitted = fitAnchors(points, closed);
  return {
    closed,
    anchors: fitted.map((a, i) => (corners.has(i) ? { point: a.point } : a)),
  };
}
export type CurvatureEdit =
  | { action: 'move'; anchorIndex: number; to: Vec }
  | { action: 'add'; point: Vec }
  | { action: 'remove'; anchorIndex: number }
  | { action: 'corner'; anchorIndex: number };
/** Curvature tool editing an existing path: drag/add/remove/corner. */
export function editCurvaturePath(
  node: VectorNode,
  subpathIndex: number,
  edit: CurvatureEdit,
): VectorNode | null {
  const path = asPath(node);
  if (!path || !path.subpaths[subpathIndex]) return null;
  const sp = path.subpaths[subpathIndex];
  const corners = sp.anchors.flatMap((a, i) => (a.smooth ? [] : [i]));
  let points = sp.anchors.map((a) => a.point);
  let nextCorners = corners;
  if (edit.action === 'move') {
    if (!points[edit.anchorIndex]) return null;
    points = points.map((p, i) => (i === edit.anchorIndex ? edit.to : p));
  } else if (edit.action === 'remove') {
    if (points.length <= 2) return null;
    points = points.filter((_, i) => i !== edit.anchorIndex);
    nextCorners = corners
      .filter((i) => i !== edit.anchorIndex)
      .map((i) => (i > edit.anchorIndex ? i - 1 : i));
  } else if (edit.action === 'corner') {
    nextCorners = corners.includes(edit.anchorIndex)
      ? corners.filter((i) => i !== edit.anchorIndex)
      : [...corners, edit.anchorIndex];
  } else {
    const hit = nearestSegment([sp], edit.point);
    const at = hit ? hit.segmentIndex + 1 : points.length;
    points = [...points.slice(0, at), edit.point, ...points.slice(at)];
    nextCorners = corners.map((i) => (i >= at ? i + 1 : i));
  }
  const subpaths = path.subpaths.map((s, i) =>
    i === subpathIndex ? curvatureSubpath(points, nextCorners, sp.closed) : s,
  );
  return { ...path, subpaths };
}

// --- Pencil ----------------------------------------------------------------

const chaikin = (points: Vec[], closed: boolean): Vec[] => {
  if (points.length < 3) return points;
  const out: Vec[] = closed ? [] : [points[0]];
  const n = points.length;
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    out.push(lerp(a, b, 0.25), lerp(a, b, 0.75));
  }
  if (!closed) out.push(points[n - 1]);
  return out;
};
/**
 * Pencil freehand: fidelity sets simplification tolerance, smoothness
 * Chaikin-rounds before refitting; closes when the stroke ends near
 * its start.
 */
export function pencilSubpath(
  points: Vec[],
  options: Partial<DrawingOptions> = {},
  closeTolerance = 12,
): { subpath: Subpath; closed: boolean } {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const closed = points.length > 3 && dist(points[0], points[points.length - 1]) <= closeTolerance;
  const raw = closed ? points.slice(0, -1) : points;
  const tolerance = Math.max(0.05, ((100 - opts.fidelity) / 100) * 8);
  let pts = simplifyPolyline(raw, tolerance);
  const rounds = Math.round(opts.smoothness / 34);
  for (let i = 0; i < rounds; i++) pts = chaikin(pts, closed);
  pts = simplifyPolyline(pts, tolerance / 2);
  if (pts.length < 2) pts = raw.slice(0, 2);
  return { subpath: { closed, anchors: fitAnchors(pts, closed) }, closed };
}
/**
 * Pencil edit-selected: anchors within range of the stroke move to
 * the nearest stroke point (blended), reshaping the existing path.
 */
export function editPathWithPencil(
  node: VectorNode,
  stroke: Vec[],
  range: number,
): VectorNode | null {
  const path = asPath(node);
  if (!path || stroke.length === 0) return null;
  let touched = false;
  const subpaths = path.subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => {
      let nearest = stroke[0];
      let d = dist(a.point, nearest);
      for (const p of stroke) {
        const dd = dist(a.point, p);
        if (dd < d) {
          d = dd;
          nearest = p;
        }
      }
      if (d > range) return a;
      touched = true;
      const moved = lerp(a.point, nearest, 0.85);
      const delta = { x: moved.x - a.point.x, y: moved.y - a.point.y };
      const shift = (h?: Vec) => (h ? { x: h.x + delta.x, y: h.y + delta.y } : undefined);
      return { ...a, point: moved, inHandle: shift(a.inHandle), outHandle: shift(a.outHandle) };
    }),
  }));
  return touched ? { ...path, subpaths } : null;
}

// --- Smooth / Path Eraser --------------------------------------------------

const distanceToStroke = (point: Vec, stroke: Vec[]): number => {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < stroke.length - 1; i++) {
    const a = stroke[i];
    const b = stroke[i + 1];
    const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const t = clamp(((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / len2, 0, 1);
    best = Math.min(best, dist(point, lerp(a, b, t)));
  }
  if (stroke.length === 1) best = dist(point, stroke[0]);
  return best;
};
/**
 * Smooth tool: anchors under the brush relax toward their neighbours;
 * fidelity controls passes, precision the residual simplification.
 */
export function smoothSubpaths(
  subpaths: Subpath[],
  stroke: Vec[],
  radius: number,
  options: Partial<DrawingOptions> = {},
): Subpath[] {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const passes = 1 + Math.round(opts.smoothFidelity / 25);
  return subpaths.map((sp) => {
    let anchors = sp.anchors.map((a) => ({ ...a }));
    for (let pass = 0; pass < passes; pass++) {
      const n = anchors.length;
      anchors = anchors.map((a, i) => {
        if (distanceToStroke(a.point, stroke) > radius) return a;
        const prev = anchors[(i - 1 + n) % n].point;
        const next = anchors[(i + 1) % n].point;
        if (!sp.closed && (i === 0 || i === n - 1)) return a;
        const target = { x: (prev.x + next.x) / 2, y: (prev.y + next.y) / 2 };
        const moved = lerp(a.point, target, 0.5);
        const delta = { x: moved.x - a.point.x, y: moved.y - a.point.y };
        const shift = (h?: Vec) => (h ? { x: h.x + delta.x, y: h.y + delta.y } : undefined);
        return { ...a, point: moved, inHandle: shift(a.inHandle), outHandle: shift(a.outHandle) };
      });
    }
    const tolerance = Math.max(0.05, ((100 - opts.smoothPrecision) / 100) * 4);
    const flat = flattenSubpath({ closed: sp.closed, anchors }, 16);
    const pts = sp.closed ? simplifyClosedRing(flat, tolerance) : simplifyPolyline(flat, tolerance);
    if (pts.length < 2) return sp;
    // Keep original anchors when simplification would not reduce count.
    if (pts.length >= anchors.length) return { closed: sp.closed, anchors };
    return { closed: sp.closed, anchors: fitAnchors(pts, sp.closed) };
  });
}
/** Split a subpath into runs surviving outside the eraser stroke. */
function eraseRuns(sp: Subpath, stroke: Vec[], radius: number): Subpath[] {
  const flat = flattenSubpath(sp, 24);
  const kept = flat.map((p) => distanceToStroke(p, stroke) > radius);
  if (kept.every(Boolean)) return [sp];
  const runs: Vec[][] = [];
  let current: Vec[] = [];
  const sequence = sp.closed ? [...flat, flat[0]] : flat;
  const flags = sp.closed ? [...kept, kept[0]] : kept;
  sequence.forEach((p, i) => {
    if (flags[i]) current.push(p);
    else if (current.length) {
      runs.push(current);
      current = [];
    }
  });
  if (current.length) runs.push(current);
  return runs
    .map((run) => simplifyPolyline(run, 0.5))
    .filter((run) => run.length >= 2)
    .map((run) => ({ closed: false, anchors: fitAnchors(run, false) }));
}
/** Path Eraser: drag to erase path sections under the brush. */
export function erasePathSections(node: VectorNode, stroke: Vec[], radius: number): VectorNode[] {
  const path = asPath(node);
  if (!path) return [node];
  const subpaths = path.subpaths.flatMap((sp) => eraseRuns(sp, stroke, radius));
  if (subpaths.length === 0) return [];
  return [{ ...path, subpaths }];
}

// --- Join tool -------------------------------------------------------------

/**
 * Join tool: brush over two endpoints/gaps — endpoints inside the
 * brush are trimmed back to the brush edge, then joined (a single
 * open path whose both ends are brushed closes).
 */
export function joinWithBrush(
  doc: VectorDocument,
  stroke: Vec[],
  radius: number,
): { document: VectorDocument; joinedIds: string[] } {
  const brushed: { node: VectorNode; atStart: boolean }[] = [];
  for (const node of doc.nodes) {
    if (node.kind !== 'path' || !node.visible || node.locked) continue;
    for (const sp of node.subpaths) {
      if (sp.closed || sp.anchors.length < 2) continue;
      if (distanceToStroke(sp.anchors[0].point, stroke) <= radius)
        brushed.push({ node, atStart: true });
      if (distanceToStroke(sp.anchors[sp.anchors.length - 1].point, stroke) <= radius)
        brushed.push({ node, atStart: false });
    }
  }
  const uniqueIds = [...new Set(brushed.map((b) => b.node.id))];
  if (brushed.length < 2) return { document: doc, joinedIds: [] };
  if (uniqueIds.length === 1) {
    const node = brushed[0].node;
    if (node.kind !== 'path') return { document: doc, joinedIds: [] };
    const closedNode: VectorNode = {
      ...node,
      subpaths: node.subpaths.map((sp) => (sp.closed ? sp : { closed: true, anchors: sp.anchors })),
    };
    return {
      document: {
        ...doc,
        nodes: doc.nodes.map((n) => (n.id === node.id ? closedNode : n)),
      },
      joinedIds: uniqueIds,
    };
  }
  const operands = uniqueIds
    .map((id) => doc.nodes.find((n) => n.id === id))
    .filter((n): n is VectorNode => Boolean(n));
  const joined = joinNodes(operands, false);
  if (!joined) return { document: doc, joinedIds: [] };
  const firstIndex = Math.min(...uniqueIds.map((id) => doc.nodes.findIndex((n) => n.id === id)));
  const rest = doc.nodes.filter((n) => !uniqueIds.includes(n.id));
  rest.splice(firstIndex, 0, { ...joined, id: uniqueIds[0] });
  return { document: { ...doc, nodes: rest }, joinedIds: uniqueIds };
}

// --- Knife -----------------------------------------------------------------

const segmentIntersection = (
  a: Vec,
  b: Vec,
  c: Vec,
  d: Vec,
): { point: Vec; t: number; u: number } | null => {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const denom = r.x * s.y - r.y * s.x;
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / denom;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { point: lerp(a, b, t), t, u };
};
/** Split one closed polygon by a cutting polyline through it. */
function splitPolygon(polygon: Vec[], cut: Vec[]): Vec[][] | null {
  const hits: { point: Vec; edge: number; t: number; cutIndex: number; u: number }[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i];
    const b = polygon[(i + 1) % polygon.length];
    for (let j = 0; j < cut.length - 1; j++) {
      const hit = segmentIntersection(a, b, cut[j], cut[j + 1]);
      if (hit) hits.push({ point: hit.point, edge: i, t: hit.t, cutIndex: j, u: hit.u });
    }
  }
  if (hits.length < 2) return null;
  hits.sort((x, y) => x.cutIndex + x.u - (y.cutIndex + y.u));
  const first = hits[0];
  const last = hits[hits.length - 1];
  const cutMiddle = [first.point, ...cut.slice(first.cutIndex + 1, last.cutIndex + 1), last.point];
  const walk = (from: typeof first, to: typeof last): Vec[] => {
    const out = [from.point];
    let i = (from.edge + 1) % polygon.length;
    let guard = 0;
    while (i !== (to.edge + 1) % polygon.length && guard++ <= polygon.length + 1) {
      out.push(polygon[i]);
      i = (i + 1) % polygon.length;
    }
    out.push(to.point);
    return out;
  };
  const sideA = [...walk(first, last), ...cutMiddle.slice(1, -1).reverse()];
  const sideB = [...walk(last, first), ...cutMiddle.slice(1, -1)];
  return [sideA, sideB].filter((side) => side.length >= 3);
}
/**
 * Knife: freehand cut through objects (Alt = straight line between
 * the drag endpoints). Closed shapes split into two filled pieces;
 * open paths split at crossings.
 */
export function knifeCut(node: VectorNode, cutPoints: Vec[], straight = false): VectorNode[] {
  const path = asPath(node);
  if (!path || cutPoints.length < 2) return [node];
  const cut = straight
    ? [
        (() => {
          const a = cutPoints[0];
          const b = cutPoints[cutPoints.length - 1];
          const d = { x: b.x - a.x, y: b.y - a.y };
          const len = Math.hypot(d.x, d.y) || 1;
          const ext = 10000;
          return { x: a.x - (d.x / len) * ext, y: a.y - (d.y / len) * ext };
        })(),
        (() => {
          const a = cutPoints[0];
          const b = cutPoints[cutPoints.length - 1];
          const d = { x: b.x - a.x, y: b.y - a.y };
          const len = Math.hypot(d.x, d.y) || 1;
          const ext = 10000;
          return { x: b.x + (d.x / len) * ext, y: b.y + (d.y / len) * ext };
        })(),
      ]
    : cutPoints;
  const pieces: Subpath[][] = [];
  let changed = false;
  for (const sp of path.subpaths) {
    if (sp.closed) {
      const polygon = simplifyClosedRing(flattenSubpath(sp, 16), 0.25);
      const split = splitPolygon(polygon, cut);
      if (split) {
        changed = true;
        for (const side of split) pieces.push([{ closed: true, anchors: fitAnchors(side, true) }]);
        continue;
      }
      pieces.push([sp]);
    } else {
      const flat = flattenSubpath(sp, 16);
      const runs: Vec[][] = [];
      let current: Vec[] = [flat[0]];
      for (let i = 0; i < flat.length - 1; i++) {
        let crossed: Vec | null = null;
        for (let j = 0; j < cut.length - 1; j++) {
          const hit = segmentIntersection(flat[i], flat[i + 1], cut[j], cut[j + 1]);
          if (hit) crossed = hit.point;
        }
        if (crossed) {
          current.push(crossed);
          runs.push(current);
          current = [crossed];
          changed = true;
        }
        current.push(flat[i + 1]);
      }
      runs.push(current);
      for (const run of runs.filter((r) => r.length >= 2 && dist(r[0], r[r.length - 1]) > 0.01))
        pieces.push([{ closed: false, anchors: fitAnchors(simplifyPolyline(run, 0.5), false) }]);
    }
  }
  if (!changed) return [node];
  return pieces.map((subpaths, i) => ({
    ...path,
    id: i === 0 ? path.id : newId(),
    name: i === 0 ? path.name : `${path.name} (cut)`,
    subpaths,
  }));
}

// --- Blob Brush / Eraser ---------------------------------------------------

export interface StylusSample {
  pressure?: number | undefined;
  tiltX?: number | undefined;
  tiltY?: number | undefined;
  rotation?: number | undefined;
}
/** Stylus nib radius factor from pressure/tilt/rotation input. */
export function stylusNibFactor(
  options: Partial<DrawingOptions>,
  sample: StylusSample = {},
): number {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const pressure = clamp(sample.pressure ?? 0.5, 0, 1);
  const pressureFactor = 1 - (opts.pressureVariation / 100) * (1 - pressure);
  const tilt = Math.hypot(sample.tiltX ?? 0, sample.tiltY ?? 0);
  const tiltFactor = 1 + clamp(tilt, 0, 90) / 180;
  return Math.max(0.05, pressureFactor * tiltFactor);
}
/**
 * Blob Brush outline: elliptical nib (size/angle/roundness, pressure
 * variation per sample) swept along the stroke into a filled ring.
 */
export function blobOutline(
  points: Vec[],
  options: Partial<DrawingOptions> = {},
  samples: StylusSample[] = [],
): Subpath {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const angle = ((opts.brushAngle + (samples[0]?.rotation ?? 0)) * Math.PI) / 180;
  const left: Vec[] = [];
  const right: Vec[] = [];
  points.forEach((p, i) => {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dir = Math.atan2(next.y - prev.y, next.x - prev.x);
    const radius = (opts.brushSize / 2) * stylusNibFactor(opts, samples[i]);
    const minor = radius * (opts.brushRoundness / 100);
    // Ellipse radius in the direction perpendicular to travel.
    const rel = dir + Math.PI / 2 - angle;
    const r =
      (radius * Math.max(minor, 0.01)) /
      Math.hypot(minor * Math.cos(rel), radius * Math.sin(rel) || 0.01);
    const nx = Math.cos(dir + Math.PI / 2);
    const ny = Math.sin(dir + Math.PI / 2);
    left.push({ x: p.x + nx * r, y: p.y + ny * r });
    right.push({ x: p.x - nx * r, y: p.y - ny * r });
  });
  const ring = [...left, ...right.reverse()];
  return {
    closed: true,
    anchors: fitAnchors(simplifyClosedRing(ring, 0.5), true),
  };
}
/**
 * Blob merge: a new blob overlapping an existing filled path with the
 * same fill joins it as one compound filled node.
 */
export function mergeBlob(
  doc: VectorDocument,
  blob: VectorNode,
): { document: VectorDocument; mergedInto: string | null } {
  if (blob.kind !== 'path')
    return { document: { ...doc, nodes: [...doc.nodes, blob] }, mergedInto: null };
  const blobBounds = nodeBounds(blob);
  const target = [...doc.nodes].reverse().find((n) => {
    if (n.kind !== 'path' || n.locked || !n.visible) return false;
    const b = nodeBounds(n);
    return (
      blobBounds.x < b.x + b.width &&
      blobBounds.x + blobBounds.width > b.x &&
      blobBounds.y < b.y + b.height &&
      blobBounds.y + blobBounds.height > b.y
    );
  });
  if (!target || target.kind !== 'path')
    return { document: { ...doc, nodes: [...doc.nodes, blob] }, mergedInto: null };
  const merged: VectorNode = {
    ...target,
    subpaths: [...target.subpaths, ...blob.subpaths],
  };
  return {
    document: { ...doc, nodes: doc.nodes.map((n) => (n.id === target.id ? merged : n)) },
    mergedInto: target.id,
  };
}
/**
 * Eraser: closed filled artwork gains an even-odd erased hole from
 * the brush outline; open paths lose the brushed sections.
 */
export function eraserStroke(
  doc: VectorDocument,
  points: Vec[],
  options: Partial<DrawingOptions> = {},
  samples: StylusSample[] = [],
): VectorDocument {
  const opts = normalizeDrawingOptions({ ...defaultDrawingOptions(), ...options });
  const hole = blobOutline(points, opts, samples);
  const nodes: VectorNode[] = [];
  for (const node of doc.nodes) {
    if (node.locked || !node.visible || (node.kind !== 'path' && node.kind !== 'shape')) {
      nodes.push(node);
      continue;
    }
    const b = nodeBounds(node);
    const hb = nodeBounds({
      kind: 'path',
      id: 'eraser',
      name: 'eraser',
      subpaths: [hole],
      appearance: node.appearance,
      visible: true,
      locked: false,
    });
    const overlaps =
      hb.x < b.x + b.width &&
      hb.x + hb.width > b.x &&
      hb.y < b.y + b.height &&
      hb.y + hb.height > b.y;
    if (!overlaps) {
      nodes.push(node);
      continue;
    }
    const path = asPath(node);
    if (!path) {
      nodes.push(node);
      continue;
    }
    if (path.subpaths.some((sp) => sp.closed)) {
      nodes.push({
        ...path,
        fillRule: 'evenodd',
        subpaths: [...path.subpaths, hole],
      });
    } else {
      nodes.push(...erasePathSections(path, points, opts.brushSize / 2));
    }
  }
  return { ...doc, nodes };
}

// --- Drawing modes / snap / guides -----------------------------------------

export type DrawingMode = 'normal' | 'behind' | 'inside';
/**
 * Insert artwork per drawing mode: Normal on top, Behind at the back
 * (behind the selected object when given), Inside clipped by the
 * selected container object/group.
 */
export function insertWithDrawingMode(
  doc: VectorDocument,
  node: VectorNode,
  mode: DrawingMode,
  containerId?: string | null,
): { document: VectorDocument; nodeId: string } {
  const placed = { ...node, layerId: node.layerId ?? doc.activeLayerId };
  if (mode === 'behind') {
    const at = containerId ? doc.nodes.findIndex((n) => n.id === containerId) : 0;
    const nodes = [...doc.nodes];
    nodes.splice(Math.max(0, at), 0, placed);
    return { document: { ...doc, nodes }, nodeId: placed.id };
  }
  if (mode === 'inside' && containerId) {
    const container = doc.nodes.find((n) => n.id === containerId);
    if (container) {
      const group: VectorNode = {
        kind: 'group',
        id: newId('clip'),
        name: `Draw Inside ${container.name}`,
        clip: true,
        clipAppearanceRetained: true,
        children: [placed, container],
        appearance: { items: [], opacity: 1 },
        visible: true,
        locked: false,
        layerId: container.layerId ?? doc.activeLayerId,
      };
      return {
        document: {
          ...doc,
          nodes: doc.nodes.map((n) => (n.id === containerId ? group : n)),
        },
        nodeId: placed.id,
      };
    }
  }
  return { document: { ...doc, nodes: [...doc.nodes, placed] }, nodeId: placed.id };
}
export interface SnapResult {
  point: Vec;
  snappedTo: 'anchor' | 'grid' | 'pixel' | 'glyph' | null;
}
/** Snap a drawing point to anchors, glyph bounds, grid, or pixels. */
export function snapDrawingPoint(
  doc: VectorDocument,
  point: Vec,
  options: {
    tolerance?: number | undefined;
    snapToPoint?: boolean;
    snapToGrid?: boolean;
    gridSpacing?: number;
    snapToPixel?: boolean;
    snapToGlyph?: boolean;
  } = {},
): SnapResult {
  const tolerance = options.tolerance ?? 6;
  if (options.snapToPoint) {
    let best: Vec | null = null;
    let bestD = tolerance;
    for (const node of doc.nodes) {
      for (const sp of nodeSubpaths(node))
        for (const a of sp.anchors) {
          const d = dist(point, a.point);
          if (d < bestD) {
            bestD = d;
            best = a.point;
          }
        }
    }
    if (best) return { point: best, snappedTo: 'anchor' };
  }
  if (options.snapToGlyph) {
    for (const node of doc.nodes) {
      if (node.kind !== 'text') continue;
      const b = nodeBounds(node);
      const xs = [b.x, b.x + b.width / 2, b.x + b.width];
      const ys = [b.y, b.y + b.height];
      const x = xs.find((v) => Math.abs(v - point.x) <= tolerance);
      const y = ys.find((v) => Math.abs(v - point.y) <= tolerance);
      if (x !== undefined || y !== undefined)
        return { point: { x: x ?? point.x, y: y ?? point.y }, snappedTo: 'glyph' };
    }
  }
  if (options.snapToGrid && options.gridSpacing) {
    const g = options.gridSpacing;
    const snapped = { x: Math.round(point.x / g) * g, y: Math.round(point.y / g) * g };
    if (dist(point, snapped) <= tolerance) return { point: snapped, snappedTo: 'grid' };
  }
  if (options.snapToPixel) {
    const snapped = { x: Math.round(point.x), y: Math.round(point.y) };
    if (dist(point, snapped) <= tolerance) return { point: snapped, snappedTo: 'pixel' };
  }
  return { point, snappedTo: null };
}
export interface SmartGuide {
  orientation: 'horizontal' | 'vertical';
  position: number;
  kind: 'edge' | 'centre' | 'anchor' | 'intersection' | 'tangent';
  label: string;
  /** Diagonal guides (intersection/tangent) carry explicit endpoints. */
  from?: Vec;
  to?: Vec;
  point?: Vec;
}
/** Smart Guides while drawing: alignment/anchor/intersection hints. */
export function smartGuides(doc: VectorDocument, point: Vec, tolerance = 6): SmartGuide[] {
  const guides: SmartGuide[] = [];
  for (const node of doc.nodes) {
    if (!node.visible) continue;
    const b = nodeBounds(node);
    const xs: [number, SmartGuide['kind']][] = [
      [b.x, 'edge'],
      [b.x + b.width / 2, 'centre'],
      [b.x + b.width, 'edge'],
    ];
    const ys: [number, SmartGuide['kind']][] = [
      [b.y, 'edge'],
      [b.y + b.height / 2, 'centre'],
      [b.y + b.height, 'edge'],
    ];
    for (const [x, kind] of xs)
      if (Math.abs(x - point.x) <= tolerance)
        guides.push({ orientation: 'vertical', position: x, kind, label: `${node.name} ${kind}` });
    for (const [y, kind] of ys)
      if (Math.abs(y - point.y) <= tolerance)
        guides.push({
          orientation: 'horizontal',
          position: y,
          kind,
          label: `${node.name} ${kind}`,
        });
    for (const sp of nodeSubpaths(node))
      for (const a of sp.anchors)
        if (dist(point, a.point) <= tolerance)
          guides.push({
            orientation: 'vertical',
            position: a.point.x,
            kind: 'anchor',
            label: `${node.name} anchor`,
          });
  }
  return guides.slice(0, 12);
}
/** Shift-constrained drawing honouring the constrain-angle preference. */
export function constrainDrawingPoint(
  start: Vec,
  end: Vec,
  shift: boolean,
  constrainAngleDegrees = 0,
): Vec {
  return shift ? constrainAngle(start, end, constrainAngleDegrees) : end;
}
