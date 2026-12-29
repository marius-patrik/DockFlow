/** Part 1 of 2 — split from ../drawing.ts; entry re-exports all parts. */
import {
  type Anchor,
  flattenSubpath,
  nodeSubpaths,
  type Subpath,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from '../model';
import { fitAnchors, simplifyPolyline, splitSegment } from '../path-ops';

export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Vec, b: Vec, t: number): Vec => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});
export const clamp = (v: number, lo: number, hi: number) =>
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
export function simplifyClosedRing(points: Vec[], tolerance: number): Vec[] {
  if (points.length < 4) return points;
  let far = 0;
  let farD = -1;
  const firstPoint = points[0] ?? { x: 0, y: 0 };
  points.forEach((p, i) => {
    const d = dist(p, firstPoint);
    if (d > farD) {
      farD = d;
      far = i;
    }
  });
  const a = simplifyPolyline(points.slice(0, far + 1), tolerance);
  const b = simplifyPolyline([...points.slice(far), firstPoint], tolerance);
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
      const firstAnchor = sp.anchors[0];
      const lastAnchor = sp.anchors[sp.anchors.length - 1];
      if (!firstAnchor || !lastAnchor) return;
      const ends = [
        { atStart: true, point: firstAnchor.point },
        { atStart: false, point: lastAnchor.point },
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
    const firstAnchor = anchors[0];
    const lastAnchor = anchors[anchors.length - 1];
    if (
      anchors.length > 2 &&
      firstAnchor &&
      lastAnchor &&
      dist(firstAnchor.point, lastAnchor.point) <= closeTolerance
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
      if (a === undefined || b === undefined) continue;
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
export const asPath = (node: VectorNode): Extract<VectorNode, { kind: 'path' }> | null =>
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
    if (!a || !b) return sp;
    const split = splitSegment(a, b, clamp(hit.t, 0.02, 0.98));
    const anchors = [...sp.anchors];
    anchors[hit.segmentIndex] = split.a;
    if (hit.segmentIndex + 1 < n) anchors[hit.segmentIndex + 1] = split.b;
    else {
      const firstAnchor = anchors[0];
      if (firstAnchor) anchors[0] = { ...firstAnchor, inHandle: split.b.inHandle };
    }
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
                prev: sp.closed || hit.anchorIndex > 0 ? prev?.point : undefined,
                next: sp.closed || hit.anchorIndex < n - 1 ? next?.point : undefined,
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

export const chaikin = (points: Vec[], closed: boolean): Vec[] => {
  if (points.length < 3) return points;
  const firstPoint = points[0];
  const out: Vec[] = closed || !firstPoint ? [] : [firstPoint];
  const n = points.length;
  const segments = closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    out.push(lerp(a, b, 0.25), lerp(a, b, 0.75));
  }
  const lastPoint = points[n - 1];
  if (!closed && lastPoint) out.push(lastPoint);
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
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];
  const closed =
    points.length > 3 &&
    firstPoint !== undefined &&
    lastPoint !== undefined &&
    dist(firstPoint, lastPoint) <= closeTolerance;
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
      let nearest = stroke[0] ?? a.point;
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

export const distanceToStroke = (point: Vec, stroke: Vec[]): number => {
  let best = Number.POSITIVE_INFINITY;
  for (let i = 0; i < stroke.length - 1; i++) {
    const a = stroke[i];
    const b = stroke[i + 1];
    if (a === undefined || b === undefined) continue;
    const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1;
    const t = clamp(((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / len2, 0, 1);
    best = Math.min(best, dist(point, lerp(a, b, t)));
  }
  const onlyPoint = stroke[0];
  if (stroke.length === 1 && onlyPoint) best = dist(point, onlyPoint);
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
        const prev = anchors[(i - 1 + n) % n]?.point ?? a.point;
        const next = anchors[(i + 1) % n]?.point ?? a.point;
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
export function eraseRuns(sp: Subpath, stroke: Vec[], radius: number): Subpath[] {
  const flat = flattenSubpath(sp, 24);
  const kept = flat.map((p) => distanceToStroke(p, stroke) > radius);
  if (kept.every(Boolean)) return [sp];
  const runs: Vec[][] = [];
  let current: Vec[] = [];
  const flatFirst = flat[0];
  const sequence = sp.closed && flatFirst ? [...flat, flatFirst] : flat;
  const flags = sp.closed && flatFirst ? [...kept, kept[0] ?? false] : kept;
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
