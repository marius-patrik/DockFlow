/**
 * Blend spine on-canvas editing engine (parity §14, PLAN row 40).
 *
 * The blend container already evaluates along `BlendSpec.spine` and
 * `editBlendSpine` (transform-system) moves/adds/deletes anchors by index.
 * What a canvas overlay still needs is the interaction layer: where to draw
 * anchors/handles, what a pointer press grabs (handle > anchor > segment),
 * dragging anchors with their handles, dragging a smooth anchor's handle
 * with the opposite handle following, inserting an anchor on a segment
 * without changing the curve shape (de Casteljau split), deleting anchors
 * without collapsing the spine below two points, and smooth/corner
 * conversion. Pure and shared client/server; the canvas only renders the
 * overlay geometry and forwards pointer positions.
 */

import type {
  Anchor,
  BlendSpec,
  Vec,
} from './model';
export type SpineEditResult = { ok: true; spec: BlendSpec } | { ok: false; reason: string };

const ok = (spec: BlendSpec): SpineEditResult => ({ ok: true, spec });
const refuse = (reason: string): SpineEditResult => ({ ok: false, reason });

const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });
const lerp = (a: Vec, b: Vec, t: number): Vec => add(a, scale(sub(b, a), t));
const dist = (a: Vec, b: Vec): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Anchors of the editable (first, open) spine subpath; empty when implicit. */
export function spineAnchors(spec: BlendSpec): Anchor[] {
  return spec.spine?.[0]?.anchors ?? [];
}

const withAnchors = (spec: BlendSpec, anchors: Anchor[]): BlendSpec => ({
  ...spec,
  spine: [{ closed: false, anchors }],
});

/**
 * Materialise the implicit straight spine (centre line between the two
 * source objects) so on-canvas editing can start from it. An existing
 * custom spine is returned unchanged.
 */
export function materialiseSpine(spec: BlendSpec, from: Vec, to: Vec): BlendSpec {
  if (spineAnchors(spec).length >= 2) return spec;
  return withAnchors(spec, [{ point: from }, { point: to }]);
}

// --- Overlay geometry ---------------------------------------------------------

export interface SpineOverlayAnchor {
  index: number;
  point: Vec;
  role: 'start' | 'end' | 'interior';
  smooth: boolean;
  inHandle: Vec | null;
  outHandle: Vec | null;
}

export interface SpineOverlay {
  anchors: SpineOverlayAnchor[];
  /** Sampled polyline of the spine curve for rendering. */
  polyline: Vec[];
  /** True when the spine is still the implicit centre line. */
  implicit: boolean;
}

interface Cubic {
  p0: Vec;
  c1: Vec;
  c2: Vec;
  p3: Vec;
}

const segmentCubic = (a: Anchor, b: Anchor): Cubic => ({
  p0: a.point,
  c1: a.outHandle ?? a.point,
  c2: b.inHandle ?? b.point,
  p3: b.point,
});

export function cubicPoint(cubic: Cubic, t: number): Vec {
  const u = 1 - t;
  return {
    x:
      u * u * u * cubic.p0.x +
      3 * u * u * t * cubic.c1.x +
      3 * u * t * t * cubic.c2.x +
      t * t * t * cubic.p3.x,
    y:
      u * u * u * cubic.p0.y +
      3 * u * u * t * cubic.c1.y +
      3 * u * t * t * cubic.c2.y +
      t * t * t * cubic.p3.y,
  };
}

/** Sampled points along the whole spine curve (endpoints included once). */
export function sampleSpine(spec: BlendSpec, perSegment = 24): Vec[] {
  const anchors = spineAnchors(spec);
  if (anchors.length === 0) return [];
  const first = anchors[0];
  if (!first) return [];
  const points: Vec[] = [first.point];
  for (let i = 0; i + 1 < anchors.length; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (!a || !b) continue;
    const cubic = segmentCubic(a, b);
    for (let s = 1; s <= perSegment; s++) points.push(cubicPoint(cubic, s / perSegment));
  }
  return points;
}

export function spineOverlay(spec: BlendSpec): SpineOverlay {
  const anchors = spineAnchors(spec);
  return {
    implicit: anchors.length < 2,
    polyline: sampleSpine(spec),
    anchors: anchors.map((anchor, index) => ({
      index,
      point: anchor.point,
      role: index === 0 ? 'start' : index === anchors.length - 1 ? 'end' : 'interior',
      smooth: anchor.smooth === true,
      inHandle: anchor.inHandle && dist(anchor.inHandle, anchor.point) > 0 ? anchor.inHandle : null,
      outHandle:
        anchor.outHandle && dist(anchor.outHandle, anchor.point) > 0 ? anchor.outHandle : null,
    })),
  };
}

// --- Hit testing --------------------------------------------------------------

export type SpineHit =
  | { kind: 'handle'; index: number; side: 'in' | 'out'; point: Vec; distance: number }
  | { kind: 'anchor'; index: number; point: Vec; distance: number }
  | { kind: 'segment'; index: number; t: number; point: Vec; distance: number };

/**
 * What a pointer press at `at` grabs, within `tolerance` (canvas units).
 * Handles win over anchors, anchors over the curve itself, so small
 * targets stay reachable; the nearest candidate wins inside each class.
 * Segment hits carry the curve parameter `t` for shape-preserving insert.
 */
export function hitTestSpine(spec: BlendSpec, at: Vec, tolerance = 6): SpineHit | null {
  const anchors = spineAnchors(spec);
  let bestHandle: SpineHit | null = null;
  let bestAnchor: SpineHit | null = null;
  anchors.forEach((anchor, index) => {
    const anchorDist = dist(anchor.point, at);
    if (anchorDist <= tolerance && (!bestAnchor || anchorDist < bestAnchor.distance)) {
      bestAnchor = { kind: 'anchor', index, point: anchor.point, distance: anchorDist };
    }
    for (const side of ['in', 'out'] as const) {
      const handle = side === 'in' ? anchor.inHandle : anchor.outHandle;
      if (!handle || dist(handle, anchor.point) === 0) continue;
      const handleDist = dist(handle, at);
      if (handleDist <= tolerance && (!bestHandle || handleDist < bestHandle.distance)) {
        bestHandle = { kind: 'handle', index, side, point: handle, distance: handleDist };
      }
    }
  });
  if (bestHandle) return bestHandle;
  if (bestAnchor) return bestAnchor;

  let bestSegment: SpineHit | null = null;
  for (let i = 0; i + 1 < anchors.length; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    if (!a || !b) continue;
    const cubic = segmentCubic(a, b);
    // Coarse scan, then golden-section refinement around the best sample.
    let bestT = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    const steps = 32;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const d = dist(cubicPoint(cubic, t), at);
      if (d < bestDist) {
        bestDist = d;
        bestT = t;
      }
    }
    let lo = Math.max(0, bestT - 1 / steps);
    let hi = Math.min(1, bestT + 1 / steps);
    for (let iter = 0; iter < 24; iter++) {
      const m1 = lo + (hi - lo) / 3;
      const m2 = hi - (hi - lo) / 3;
      if (dist(cubicPoint(cubic, m1), at) < dist(cubicPoint(cubic, m2), at)) hi = m2;
      else lo = m1;
    }
    const t = (lo + hi) / 2;
    const point = cubicPoint(cubic, t);
    const distance = dist(point, at);
    if (distance <= tolerance && (!bestSegment || distance < bestSegment.distance)) {
      bestSegment = { kind: 'segment', index: i, t, point, distance };
    }
  }
  return bestSegment;
}

// --- Dragging -----------------------------------------------------------------

/** Drag an anchor; its handles travel with it so the local curve keeps shape. */
export function moveSpineAnchor(spec: BlendSpec, index: number, to: Vec): SpineEditResult {
  const anchors = spineAnchors(spec);
  const anchor = anchors[index];
  if (!anchor) return refuse(`spine anchor ${index} does not exist`);
  const delta = sub(to, anchor.point);
  return ok(
    withAnchors(
      spec,
      anchors.map((a, i) =>
        i === index
          ? {
              ...a,
              point: to,
              inHandle: a.inHandle ? add(a.inHandle, delta) : a.inHandle,
              outHandle: a.outHandle ? add(a.outHandle, delta) : a.outHandle,
            }
          : a,
      ),
    ),
  );
}

/**
 * Drag one Bézier handle. On a smooth anchor the opposite handle stays
 * collinear through the anchor, keeping its own length (Illustrator
 * behaviour); on a corner anchor it is left alone.
 */
export function moveSpineHandle(
  spec: BlendSpec,
  index: number,
  side: 'in' | 'out',
  to: Vec,
): SpineEditResult {
  const anchors = spineAnchors(spec);
  const anchor = anchors[index];
  if (!anchor) return refuse(`spine anchor ${index} does not exist`);
  const next: Anchor = { ...anchor, [side === 'in' ? 'inHandle' : 'outHandle']: to };
  if (anchor.smooth) {
    const opposite = side === 'in' ? anchor.outHandle : anchor.inHandle;
    const direction = sub(to, anchor.point);
    const length = Math.hypot(direction.x, direction.y);
    if (opposite && length > 0) {
      const oppositeLength = dist(opposite, anchor.point);
      const mirrored = sub(anchor.point, scale(direction, oppositeLength / length));
      if (side === 'in') next.outHandle = mirrored;
      else next.inHandle = mirrored;
    }
  }
  return ok(
    withAnchors(
      spec,
      anchors.map((a, i) => (i === index ? next : a)),
    ),
  );
}

// --- Insert / delete / convert ------------------------------------------------

/**
 * Insert an anchor on segment `segmentIndex` at parameter `t` via de
 * Casteljau subdivision: the two resulting segments trace exactly the
 * same curve, so the blend does not jump when a point is added.
 */
export function insertSpineAnchor(
  spec: BlendSpec,
  segmentIndex: number,
  t: number,
): SpineEditResult {
  const anchors = spineAnchors(spec);
  const a = anchors[segmentIndex];
  const b = anchors[segmentIndex + 1];
  if (!a || !b) return refuse(`spine segment ${segmentIndex} does not exist`);
  if (!(t > 0 && t < 1)) return refuse('insert position must lie inside the segment');
  const cubic = segmentCubic(a, b);
  const q0 = lerp(cubic.p0, cubic.c1, t);
  const q1 = lerp(cubic.c1, cubic.c2, t);
  const q2 = lerp(cubic.c2, cubic.p3, t);
  const r0 = lerp(q0, q1, t);
  const r1 = lerp(q1, q2, t);
  const point = lerp(r0, r1, t);
  const inserted: Anchor = { point, inHandle: r0, outHandle: r1, smooth: true };
  const next = anchors.map((anchor, i) => {
    if (i === segmentIndex) return { ...anchor, outHandle: q0 };
    if (i === segmentIndex + 1) return { ...anchor, inHandle: q2 };
    return anchor;
  });
  next.splice(segmentIndex + 1, 0, inserted);
  return ok(withAnchors(spec, next));
}

/** Click-to-add: insert at the curve point nearest `at`, if within tolerance. */
export function insertSpineAnchorAtPoint(spec: BlendSpec, at: Vec, tolerance = 6): SpineEditResult {
  const hit = hitTestSpine(spec, at, tolerance);
  if (!hit || hit.kind !== 'segment') {
    return refuse('no spine segment within reach of the click');
  }
  return insertSpineAnchor(spec, hit.index, hit.t);
}

/** Delete an anchor; a spine keeps at least its two endpoints. */
export function deleteSpineAnchor(spec: BlendSpec, index: number): SpineEditResult {
  const anchors = spineAnchors(spec);
  if (!anchors[index]) return refuse(`spine anchor ${index} does not exist`);
  if (anchors.length <= 2) return refuse('a blend spine needs at least two anchors');
  return ok(
    withAnchors(
      spec,
      anchors.filter((_, i) => i !== index),
    ),
  );
}

/**
 * Convert an anchor between corner (handles removed, sharp turn) and
 * smooth (handles derived from the neighbour direction, one third of the
 * neighbour distance each side, collinear through the anchor).
 */
export function convertSpineAnchor(
  spec: BlendSpec,
  index: number,
  to: 'smooth' | 'corner',
): SpineEditResult {
  const anchors = spineAnchors(spec);
  const anchor = anchors[index];
  if (!anchor) return refuse(`spine anchor ${index} does not exist`);
  if (to === 'corner') {
    const { inHandle: _in, outHandle: _out, ...rest } = anchor;
    return ok(
      withAnchors(
        spec,
        anchors.map((a, i) => (i === index ? { ...rest, smooth: false } : a)),
      ),
    );
  }
  const prev = anchors[index - 1]?.point ?? anchor.point;
  const nextPoint = anchors[index + 1]?.point ?? anchor.point;
  const direction = sub(nextPoint, prev);
  const length = Math.hypot(direction.x, direction.y);
  if (length === 0) return refuse('spine neighbours coincide; no smooth direction');
  const unit = scale(direction, 1 / length);
  const inLength = dist(anchor.point, prev) / 3;
  const outLength = dist(nextPoint, anchor.point) / 3;
  const smooth: Anchor = {
    ...anchor,
    smooth: true,
    inHandle: sub(anchor.point, scale(unit, inLength)),
    outHandle: add(anchor.point, scale(unit, outLength)),
  };
  return ok(
    withAnchors(
      spec,
      anchors.map((a, i) => (i === index ? smooth : a)),
    ),
  );
}

/** Keyboard nudge of the selected anchor (handles travel, as with a drag). */
export function nudgeSpineAnchor(
  spec: BlendSpec,
  index: number,
  dx: number,
  dy: number,
): SpineEditResult {
  const anchor = spineAnchors(spec)[index];
  if (!anchor) return refuse(`spine anchor ${index} does not exist`);
  return moveSpineAnchor(spec, index, { x: anchor.point.x + dx, y: anchor.point.y + dy });
}
