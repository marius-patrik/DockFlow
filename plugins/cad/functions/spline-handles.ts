/**
 * Spline tangent handles (Fusion parity §3,
 * .agents/notes/requirements/fusion360.md "Spline handles: tangent
 * magnitude/direction drag"). Pure: given a fit-point spline whose
 * points carry tangent handles, resolve a handle drag (magnitude and
 * direction), a handle-mode change and the sampled curve, so a canvas
 * drag, a typed request and an agent call (cad.splineHandles.*,
 * auto-MCP) land on the same numbers. Units mm, sketch plane.
 *
 * Handle convention: a handle is a vector from its fit point; the
 * handle endpoint the user drags is `point + handle`, and that
 * endpoint is exactly the cubic Bézier control point of the adjacent
 * span (so the curve derivative at the fit point is `3 * handle`).
 * `handleIn` shapes the span arriving at the point, `handleOut` the
 * span leaving it; the first point has no `handleIn` and the last no
 * `handleOut`. A null handle means no handle: the span's control
 * point collapses onto the fit point.
 *
 * Coupling modes per interior point: `symmetric` mirrors the dragged
 * handle onto the other side (equal magnitude, opposite direction),
 * `smooth` keeps the other side's magnitude but aligns its direction
 * opposite the dragged one (G1), `broken` leaves the other side
 * untouched (a corner). Defaults reproduce the existing fit spline:
 * Catmull-Rom tangents, i.e. handle `(next - prev) / 6` interior and
 * `(next - point) / 6` at the ends (duplicated-endpoint Catmull-Rom), so sampling a default
 * spline matches `buildSpline('fit', ...)` point for point.
 *
 * Drag modifiers: `lockDirection` keeps the handle's current
 * direction and takes the magnitude from the drag's projection onto
 * it; `lockMagnitude` keeps the current magnitude and takes the
 * direction from the drag; `snapAngleDeg` snaps the resulting
 * direction to a multiple of that angle. Invalid input (fewer than
 * two points, non-finite coordinates, duplicate consecutive points,
 * out-of-range index, dragging a handle an endpoint does not have, a
 * zero-length drag result) is refused by name in `refused` with the
 * input returned unchanged, never silently approximated. Canvas drag
 * wiring remains panel work; this is the resolution it will call.
 */

export type SplineHandleVec2 = [number, number];

export type SplineHandleMode = 'symmetric' | 'smooth' | 'broken';

export type SplineHandleSide = 'in' | 'out';

export interface SplineFitPoint {
  point: SplineHandleVec2;
  /** Handle shaping the arriving span; null/absent = no handle. */
  handleIn?: SplineHandleVec2 | null | undefined;
  /** Handle shaping the leaving span; null/absent = no handle. */
  handleOut?: SplineHandleVec2 | null | undefined;
  /** Coupling between the two handles. Default 'symmetric'. */
  mode?: SplineHandleMode | undefined;
}

export interface SplineHandleDragOptions {
  /** Keep the current direction; magnitude from the drag projection. */
  lockDirection?: boolean | undefined;
  /** Keep the current magnitude; direction from the drag. */
  lockMagnitude?: boolean | undefined;
  /** Snap the resulting direction to a multiple of this many degrees. */
  snapAngleDeg?: number | undefined;
}

export interface SplineHandleGeometry {
  index: number;
  side: SplineHandleSide;
  /** Draggable endpoint: fit point + handle vector. */
  endpoint: SplineHandleVec2;
  /** Handle length, mm. */
  magnitude: number;
  /** Handle direction, degrees CCW from +x, in (-180, 180]. */
  angleDeg: number;
}

export interface SplineSpan {
  from: SplineHandleVec2;
  /** Bézier control point leaving `from` (its out-handle endpoint). */
  controlOut: SplineHandleVec2;
  /** Bézier control point arriving at `to` (its in-handle endpoint). */
  controlIn: SplineHandleVec2;
  to: SplineHandleVec2;
}

export interface SplineHandleResult {
  points: SplineFitPoint[];
  refused: string[];
}

const EPS = 1e-9;

const add = (a: SplineHandleVec2, b: SplineHandleVec2): SplineHandleVec2 => [
  a[0] + b[0],
  a[1] + b[1],
];
const sub = (a: SplineHandleVec2, b: SplineHandleVec2): SplineHandleVec2 => [
  a[0] - b[0],
  a[1] - b[1],
];
const scale = (a: SplineHandleVec2, k: number): SplineHandleVec2 => [a[0] * k, a[1] * k];
const length = (a: SplineHandleVec2): number => Math.hypot(a[0], a[1]);
const finiteVec = (a: SplineHandleVec2): boolean => Number.isFinite(a[0]) && Number.isFinite(a[1]);

function clone(points: SplineFitPoint[]): SplineFitPoint[] {
  return points.map((p) => ({
    point: [...p.point] as SplineHandleVec2,
    handleIn: p.handleIn ? ([...p.handleIn] as SplineHandleVec2) : (p.handleIn ?? null),
    handleOut: p.handleOut ? ([...p.handleOut] as SplineHandleVec2) : (p.handleOut ?? null),
    mode: p.mode ?? 'symmetric',
  }));
}

/** Named refusals for a malformed spline; empty means usable. */
export function splineHandleRefusals(points: SplineFitPoint[]): string[] {
  const refused: string[] = [];
  if (points.length < 2) refused.push('spline needs at least two fit points');
  points.forEach((p, i) => {
    if (!finiteVec(p.point)) refused.push(`fit point ${i} has non-finite coordinates`);
    for (const side of ['handleIn', 'handleOut'] as const) {
      const h = p[side];
      if (h && !finiteVec(h)) refused.push(`fit point ${i} ${side} has non-finite coordinates`);
    }
    const next = points[i + 1];
    if (next && finiteVec(p.point) && finiteVec(next.point)) {
      if (length(sub(next.point, p.point)) <= EPS) {
        refused.push(`fit points ${i} and ${i + 1} coincide`);
      }
    }
  });
  return refused;
}

/**
 * Default handles for bare fit points: Catmull-Rom tangents, matching
 * `buildSpline('fit', ...)` exactly when sampled.
 */
export function defaultSplineHandles(points: SplineHandleVec2[]): SplineHandleResult {
  const bare: SplineFitPoint[] = points.map((point) => ({ point }));
  const refused = splineHandleRefusals(bare);
  if (refused.length > 0) return { points: clone(bare), refused };
  const out = points.map((point, i) => {
    const prev = points[i - 1];
    const next = points[i + 1];
    let tangent: SplineHandleVec2;
    if (prev && next) tangent = scale(sub(next, prev), 1 / 6);
    else if (next) tangent = scale(sub(next, point), 1 / 6);
    else tangent = scale(sub(point, prev as SplineHandleVec2), 1 / 6);
    return {
      point: [...point] as SplineHandleVec2,
      handleIn: prev ? scale(tangent, -1) : null,
      handleOut: next ? tangent : null,
      mode: 'symmetric' as SplineHandleMode,
    };
  });
  return { points: out, refused: [] };
}

/** Handle endpoints/magnitudes/angles for rendering and readouts. */
export function splineHandleGeometry(points: SplineFitPoint[]): SplineHandleGeometry[] {
  const geometry: SplineHandleGeometry[] = [];
  points.forEach((p, index) => {
    for (const side of ['in', 'out'] as const) {
      const handle = side === 'in' ? p.handleIn : p.handleOut;
      if (!handle) continue;
      geometry.push({
        index,
        side,
        endpoint: add(p.point, handle),
        magnitude: length(handle),
        angleDeg: (Math.atan2(handle[1], handle[0]) * 180) / Math.PI,
      });
    }
  });
  return geometry;
}

function applyDragModifiers(
  current: SplineHandleVec2,
  dragged: SplineHandleVec2,
  options: SplineHandleDragOptions,
): { handle: SplineHandleVec2 } | { refused: string } {
  let handle = dragged;
  if (options.lockDirection) {
    const mag = length(current);
    if (mag <= EPS) return { refused: 'cannot lock direction of a zero-length handle' };
    const dir = scale(current, 1 / mag);
    const projected = dragged[0] * dir[0] + dragged[1] * dir[1];
    if (projected <= EPS) {
      return { refused: 'direction-locked drag would collapse or reverse the handle' };
    }
    handle = scale(dir, projected);
  }
  if (options.lockMagnitude) {
    const mag = length(current);
    const draggedMag = length(handle);
    if (mag <= EPS) return { refused: 'cannot lock magnitude of a zero-length handle' };
    if (draggedMag <= EPS) return { refused: 'magnitude-locked drag has no direction' };
    handle = scale(handle, mag / draggedMag);
  }
  if (options.snapAngleDeg !== undefined) {
    const step = options.snapAngleDeg;
    if (!Number.isFinite(step) || step <= 0 || step > 180) {
      return { refused: `snap angle ${step} is outside (0, 180] degrees` };
    }
    const mag = length(handle);
    if (mag <= EPS) return { refused: 'cannot angle-snap a zero-length handle' };
    const snapped = Math.round((Math.atan2(handle[1], handle[0]) * 180) / Math.PI / step) * step;
    const rad = (snapped * Math.PI) / 180;
    handle = [mag * Math.cos(rad), mag * Math.sin(rad)];
  }
  if (length(handle) <= EPS) return { refused: 'drag would make the handle zero-length' };
  return { handle };
}

/**
 * Drag one handle endpoint to `dragTo` (sketch-plane mm). The dragged
 * side takes the new vector subject to the modifiers; the other side
 * follows the point's coupling mode. Endpoints have a single handle,
 * so mode does not apply there.
 */
export function dragSplineHandle(
  points: SplineFitPoint[],
  index: number,
  side: SplineHandleSide,
  dragTo: SplineHandleVec2,
  options: SplineHandleDragOptions = {},
): SplineHandleResult {
  const refused = splineHandleRefusals(points);
  if (!finiteVec(dragTo)) refused.push('drag target has non-finite coordinates');
  const target = points[index];
  if (!target) refused.push(`fit point index ${index} is out of range`);
  if (refused.length > 0 || !target) return { points: clone(points), refused };
  if (index === 0 && side === 'in') {
    return { points: clone(points), refused: ['first fit point has no in-handle to drag'] };
  }
  if (index === points.length - 1 && side === 'out') {
    return { points: clone(points), refused: ['last fit point has no out-handle to drag'] };
  }
  const current = (side === 'in' ? target.handleIn : target.handleOut) ?? [0, 0];
  const resolved = applyDragModifiers(current, sub(dragTo, target.point), options);
  if ('refused' in resolved) return { points: clone(points), refused: [resolved.refused] };

  const out = clone(points);
  const edited = out[index] as SplineFitPoint;
  if (side === 'in') edited.handleIn = resolved.handle;
  else edited.handleOut = resolved.handle;

  const interior = index > 0 && index < points.length - 1;
  if (interior && edited.mode !== 'broken') {
    const other = side === 'in' ? edited.handleOut : edited.handleIn;
    if (other) {
      const coupled =
        edited.mode === 'smooth'
          ? scale(resolved.handle, -length(other) / length(resolved.handle))
          : scale(resolved.handle, -1);
      if (side === 'in') edited.handleOut = coupled;
      else edited.handleIn = coupled;
    }
  }
  return { points: out, refused: [] };
}

/**
 * Change a point's coupling mode, re-coupling the handles to match:
 * `symmetric` averages the two magnitudes onto the out-handle
 * direction, `smooth` aligns both directions (mean direction, own
 * magnitudes kept), `broken` changes nothing geometrically.
 */
export function setSplineHandleMode(
  points: SplineFitPoint[],
  index: number,
  mode: SplineHandleMode,
): SplineHandleResult {
  const refused = splineHandleRefusals(points);
  const target = points[index];
  if (!target) refused.push(`fit point index ${index} is out of range`);
  if (refused.length > 0 || !target) return { points: clone(points), refused };
  const out = clone(points);
  const edited = out[index] as SplineFitPoint;
  edited.mode = mode;
  const { handleIn, handleOut } = edited;
  if (!handleIn || !handleOut || mode === 'broken') return { points: out, refused: [] };
  if (length(handleIn) <= EPS || length(handleOut) <= EPS) {
    return {
      points: clone(points),
      refused: [`fit point ${index} has a zero-length handle; cannot couple modes`],
    };
  }
  if (mode === 'symmetric') {
    const mean = (length(handleIn) + length(handleOut)) / 2;
    const dir = scale(handleOut, 1 / length(handleOut));
    edited.handleOut = scale(dir, mean);
    edited.handleIn = scale(dir, -mean);
  } else {
    // Mean of the out direction and the reversed in direction.
    const meanDir = add(
      scale(handleOut, 1 / length(handleOut)),
      scale(handleIn, -1 / length(handleIn)),
    );
    if (length(meanDir) <= EPS) {
      return {
        points: clone(points),
        refused: [`fit point ${index} handles oppose exactly; no mean direction`],
      };
    }
    const dir = scale(meanDir, 1 / length(meanDir));
    edited.handleOut = scale(dir, length(handleOut));
    edited.handleIn = scale(dir, -length(handleIn));
  }
  return { points: out, refused: [] };
}

/** Bézier spans between consecutive fit points. */
export function splineSpans(points: SplineFitPoint[]): SplineSpan[] {
  const spans: SplineSpan[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i] as SplineFitPoint;
    const to = points[i + 1] as SplineFitPoint;
    spans.push({
      from: [...from.point] as SplineHandleVec2,
      controlOut: from.handleOut ? add(from.point, from.handleOut) : [...from.point],
      controlIn: to.handleIn ? add(to.point, to.handleIn) : [...to.point],
      to: [...to.point] as SplineHandleVec2,
    });
  }
  return spans;
}

/**
 * Sample the handled spline: `segmentsPerSpan` subdivisions per span,
 * endpoints included once, fit points hit exactly.
 */
export function sampleSplineWithHandles(
  points: SplineFitPoint[],
  segmentsPerSpan = 8,
): { sampled: SplineHandleVec2[]; spans: SplineSpan[]; refused: string[] } {
  const refused = splineHandleRefusals(points);
  if (!Number.isInteger(segmentsPerSpan) || segmentsPerSpan < 1 || segmentsPerSpan > 1000) {
    refused.push(`segmentsPerSpan ${segmentsPerSpan} is outside 1..1000`);
  }
  if (refused.length > 0) return { sampled: [], spans: [], refused };
  const spans = splineSpans(points);
  const sampled: SplineHandleVec2[] = [];
  for (const span of spans) {
    for (let i = 0; i < segmentsPerSpan; i++) {
      const t = i / segmentsPerSpan;
      const u = 1 - t;
      sampled.push([
        u * u * u * span.from[0] +
          3 * u * u * t * span.controlOut[0] +
          3 * u * t * t * span.controlIn[0] +
          t * t * t * span.to[0],
        u * u * u * span.from[1] +
          3 * u * u * t * span.controlOut[1] +
          3 * u * t * t * span.controlIn[1] +
          t * t * t * span.to[1],
      ]);
    }
  }
  sampled.push([...(points[points.length - 1] as SplineFitPoint).point] as SplineHandleVec2);
  return { sampled, spans, refused: [] };
}
