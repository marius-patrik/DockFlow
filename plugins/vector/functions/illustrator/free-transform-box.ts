/**
 * Free Transform (E) bounding-box engine (parity §14, PLAN row 40):
 * the pointer zones of the selection bounding box and the drag
 * semantics behind each one — drag inside moves, corner handles
 * scale, side handles scale one axis, and dragging just outside a
 * corner rotates about the box centre. Ctrl perspective distort and
 * Ctrl+Alt free distort are the corner-drag modifiers handled by the
 * transform-tool drag engine; this module owns the plain box zones
 * that engine does not classify.
 *
 * Every drag resolves to the same DialogTransform the numeric
 * dialogs produce, so preview, commit, Alt-copy and Transform Again
 * share one application path (`applyDialogTransform`). Degenerate
 * drags (zero move, pointer on the centre, zero scale) refuse by
 * name instead of applying a silent identity. Pure, shared
 * client/server; canvas pointer wiring consumes these results.
 */

import type { Rect } from './artboard-view';
import type {
  Vec,
  VectorDocument,
} from './model';
import {
  applyDialogTransform,
  type DialogTransform,
} from './transform-system';
/** Corner index: 0 TL, 1 TR, 2 BR, 3 BL (same order as distort quads). */
export type BoxCorner = 0 | 1 | 2 | 3;
/** Side index: 0 top, 1 right, 2 bottom, 3 left. */
export type BoxEdge = 0 | 1 | 2 | 3;

export type FreeTransformZone =
  | { kind: 'move' }
  | { kind: 'scale-corner'; corner: BoxCorner }
  | { kind: 'scale-edge'; edge: BoxEdge }
  | { kind: 'rotate'; corner: BoxCorner }
  | { kind: 'outside' };

export interface FreeTransformZoneHit {
  zone: FreeTransformZone;
  /** CSS cursor the canvas shows for the zone. */
  cursor: string;
}

const EPS = 1e-9;
const finiteVec = (v: Vec): boolean => Number.isFinite(v.x) && Number.isFinite(v.y);

export function boxCorners(bounds: Rect): [Vec, Vec, Vec, Vec] {
  return [
    { x: bounds.x, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y },
    { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
    { x: bounds.x, y: bounds.y + bounds.height },
  ];
}

export function boxEdgeMidpoints(bounds: Rect): [Vec, Vec, Vec, Vec] {
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  return [
    { x: cx, y: bounds.y },
    { x: bounds.x + bounds.width, y: cy },
    { x: cx, y: bounds.y + bounds.height },
    { x: bounds.x, y: cy },
  ];
}

const CORNER_CURSORS = ['nwse-resize', 'nesw-resize', 'nwse-resize', 'nesw-resize'] as const;
const EDGE_CURSORS = ['ns-resize', 'ew-resize', 'ns-resize', 'ew-resize'] as const;

/**
 * Classify a pointer position against the bounding box. Handles win
 * over the interior, the interior wins over the rotate ring, and the
 * rotate ring is the exterior quadrant beyond each corner within
 * `rotateTolerance` of it. `tolerance` is in document units (the
 * canvas divides its screen-space handle size by zoom).
 */
export function classifyFreeTransformPoint(
  bounds: Rect,
  point: Vec,
  tolerance = 6,
  rotateTolerance = tolerance * 2.5,
): FreeTransformZoneHit {
  if (
    !finiteVec(point) ||
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    bounds.width < 0 ||
    bounds.height < 0 ||
    tolerance < 0 ||
    rotateTolerance < 0
  ) {
    return { zone: { kind: 'outside' }, cursor: 'default' };
  }
  const corners = boxCorners(bounds);
  for (let i = 0; i < 4; i++) {
    const c = corners[i] as Vec;
    if (Math.abs(point.x - c.x) <= tolerance && Math.abs(point.y - c.y) <= tolerance) {
      return {
        zone: { kind: 'scale-corner', corner: i as BoxCorner },
        cursor: CORNER_CURSORS[i] as string,
      };
    }
  }
  const edges = boxEdgeMidpoints(bounds);
  for (let i = 0; i < 4; i++) {
    const e = edges[i] as Vec;
    if (Math.abs(point.x - e.x) <= tolerance && Math.abs(point.y - e.y) <= tolerance) {
      return {
        zone: { kind: 'scale-edge', edge: i as BoxEdge },
        cursor: EDGE_CURSORS[i] as string,
      };
    }
  }
  const inside =
    point.x >= bounds.x &&
    point.x <= bounds.x + bounds.width &&
    point.y >= bounds.y &&
    point.y <= bounds.y + bounds.height;
  if (inside) return { zone: { kind: 'move' }, cursor: 'move' };
  for (let i = 0; i < 4; i++) {
    const c = corners[i] as Vec;
    // Exterior quadrant: strictly beyond the corner on both axes,
    // in the direction away from the box centre.
    const outwardX = i === 0 || i === 3 ? point.x < c.x : point.x > c.x;
    const outwardY = i === 0 || i === 1 ? point.y < c.y : point.y > c.y;
    if (
      outwardX &&
      outwardY &&
      Math.abs(point.x - c.x) <= rotateTolerance &&
      Math.abs(point.y - c.y) <= rotateTolerance
    ) {
      return { zone: { kind: 'rotate', corner: i as BoxCorner }, cursor: 'grab' };
    }
  }
  return { zone: { kind: 'outside' }, cursor: 'default' };
}

export interface FreeTransformBoxDrag {
  bounds: Rect;
  zone: FreeTransformZone;
  start: Vec;
  current: Vec;
  modifiers?:
    | {
        /** Move: dominant axis. Rotate: 15° steps. Scale: uniform. */
        shift?: boolean | undefined;
        /** Alt during a drag transforms a copy; on scale handles it
         * also scales from the centre instead of the opposite side. */
        alt?: boolean | undefined;
      }
    | undefined;
  scaleStrokes?: boolean | undefined;
}

export type FreeTransformBoxResolution =
  { ok: true; spec: DialogTransform; pivot: Vec; copy: boolean } | { ok: false; refusal: string };

const refuse = (refusal: string): FreeTransformBoxResolution => ({ ok: false, refusal });

/** Normalize to (-180, 180]. */
function normalizeAngle(angle: number): number {
  let a = angle % 360;
  if (a <= -180) a += 360;
  if (a > 180) a -= 360;
  return a;
}

function resolveMove(drag: FreeTransformBoxDrag, shift: boolean, copy: boolean) {
  let dx = drag.current.x - drag.start.x;
  let dy = drag.current.y - drag.start.y;
  if (shift) {
    // Constrain to the dominant axis.
    if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
    else dx = 0;
  }
  if (Math.abs(dx) < EPS && Math.abs(dy) < EPS) return refuse('zero-move');
  return {
    ok: true as const,
    spec: { kind: 'move', dx, dy } satisfies DialogTransform,
    pivot: drag.start,
    copy,
  };
}

function resolveRotate(drag: FreeTransformBoxDrag, shift: boolean, copy: boolean) {
  const centre = {
    x: drag.bounds.x + drag.bounds.width / 2,
    y: drag.bounds.y + drag.bounds.height / 2,
  };
  const from = { x: drag.start.x - centre.x, y: drag.start.y - centre.y };
  const to = { x: drag.current.x - centre.x, y: drag.current.y - centre.y };
  if (Math.hypot(from.x, from.y) < EPS) return refuse('drag-starts-on-centre');
  if (Math.hypot(to.x, to.y) < EPS) return refuse('drag-ends-on-centre');
  let angle = normalizeAngle(
    ((Math.atan2(to.y, to.x) - Math.atan2(from.y, from.x)) * 180) / Math.PI,
  );
  if (shift) angle = normalizeAngle(Math.round(angle / 15) * 15);
  if (angle === 0) return refuse('zero-rotation');
  return {
    ok: true as const,
    spec: { kind: 'rotate', angle } satisfies DialogTransform,
    pivot: centre,
    copy,
  };
}

function scaleResult(
  scaleX: number,
  scaleY: number,
  pivot: Vec,
  copy: boolean,
): FreeTransformBoxResolution {
  if (!Number.isFinite(scaleX) || !Number.isFinite(scaleY)) return refuse('non-finite-scale');
  if (scaleX === 0 || scaleY === 0) return refuse('zero-scale');
  if (scaleX === 100 && scaleY === 100) return refuse('identity-scale');
  return { ok: true, spec: { kind: 'scale', scaleX, scaleY }, pivot, copy };
}

function resolveScaleCorner(
  drag: FreeTransformBoxDrag,
  corner: BoxCorner,
  shift: boolean,
  copy: boolean,
): FreeTransformBoxResolution {
  const corners = boxCorners(drag.bounds);
  const grabbed = corners[corner] as Vec;
  const pivot = copy
    ? {
        x: drag.bounds.x + drag.bounds.width / 2,
        y: drag.bounds.y + drag.bounds.height / 2,
      }
    : (corners[(corner + 2) % 4] as Vec);
  const fromX = grabbed.x - pivot.x;
  const fromY = grabbed.y - pivot.y;
  if (Math.abs(fromX) < EPS || Math.abs(fromY) < EPS) return refuse('degenerate-bounds');
  let scaleX = ((drag.current.x - pivot.x) / fromX) * 100;
  let scaleY = ((drag.current.y - pivot.y) / fromY) * 100;
  if (shift) {
    // Uniform: the axis dragged farther (proportionally) wins, each
    // axis keeps the flip sign it earned crossing the pivot.
    const uniform = Math.max(Math.abs(scaleX), Math.abs(scaleY));
    scaleX = Math.sign(scaleX || 1) * uniform;
    scaleY = Math.sign(scaleY || 1) * uniform;
  }
  return scaleResult(scaleX, scaleY, pivot, copy);
}

function resolveScaleEdge(
  drag: FreeTransformBoxDrag,
  edge: BoxEdge,
  shift: boolean,
  copy: boolean,
): FreeTransformBoxResolution {
  const { bounds } = drag;
  const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const midpoints = boxEdgeMidpoints(bounds);
  const grabbed = midpoints[edge] as Vec;
  const pivot = copy ? centre : (midpoints[(edge + 2) % 4] as Vec);
  const horizontal = edge === 1 || edge === 3;
  const from = horizontal ? grabbed.x - pivot.x : grabbed.y - pivot.y;
  if (Math.abs(from) < EPS) return refuse('degenerate-bounds');
  const to = horizontal ? drag.current.x - pivot.x : drag.current.y - pivot.y;
  const factor = (to / from) * 100;
  // Dragging a side handle past the opposite side flips the object,
  // matching bounding-box behaviour; zero is refused in scaleResult.
  return horizontal
    ? scaleResult(factor, shift ? factor : 100, pivot, copy)
    : scaleResult(shift ? factor : 100, factor, pivot, copy);
}

/** Resolve a bounding-box drag to a dialog transform (preview = resolve only). */
export function resolveFreeTransformBoxDrag(
  drag: FreeTransformBoxDrag,
): FreeTransformBoxResolution {
  if (!finiteVec(drag.start) || !finiteVec(drag.current)) return refuse('non-finite-pointer');
  if (
    !Number.isFinite(drag.bounds.x) ||
    !Number.isFinite(drag.bounds.y) ||
    !Number.isFinite(drag.bounds.width) ||
    !Number.isFinite(drag.bounds.height) ||
    drag.bounds.width < 0 ||
    drag.bounds.height < 0
  ) {
    return refuse('degenerate-bounds');
  }
  const shift = drag.modifiers?.shift ?? false;
  const copy = drag.modifiers?.alt ?? false;
  switch (drag.zone.kind) {
    case 'move':
      return resolveMove(drag, shift, copy);
    case 'rotate':
      return resolveRotate(drag, shift, copy);
    case 'scale-corner':
      return resolveScaleCorner(drag, drag.zone.corner, shift, copy);
    case 'scale-edge':
      return resolveScaleEdge(drag, drag.zone.edge, shift, copy);
    case 'outside':
      return refuse('outside-bounding-box');
  }
}

export interface FreeTransformBoxApplyResult {
  document: VectorDocument;
  nodeIds: string[];
  resolution: FreeTransformBoxResolution;
}

/** Commit a resolved bounding-box drag to the selection. */
export function applyFreeTransformBoxDrag(
  doc: VectorDocument,
  ids: string[],
  drag: FreeTransformBoxDrag,
): FreeTransformBoxApplyResult {
  const resolution = resolveFreeTransformBoxDrag(drag);
  if (!resolution.ok) return { document: doc, nodeIds: ids, resolution };
  if (ids.length === 0) {
    return { document: doc, nodeIds: ids, resolution: refuse('no-selection') };
  }
  const result = applyDialogTransform(doc, ids, resolution.spec, {
    pivot: resolution.pivot,
    copy: resolution.copy,
    scaleStrokes: drag.scaleStrokes,
  });
  return { document: result.document, nodeIds: result.nodeIds, resolution };
}
