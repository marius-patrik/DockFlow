/**
 * Transform-tool gestures (parity §14): the canvas half of the Rotate,
 * Reflect, Scale and Shear tools. Alt-click sets an absolute pivot (or
 * reflect axis origin) and opens the tool dialog with Illustrator's
 * defaults; dragging with the tool derives the dialog spec from the
 * pointer geometry. Pure, shared client/server; the canvas pointer
 * wiring and dialog rendering remain. Specs returned here feed
 * `applyDialogTransform` / `recordTransform` unchanged, so a gesture
 * transform repeats through Transform Again with an absolute pivot.
 */

import type { Rect } from './artboard-view';
import type { Vec } from './model';
import {
  type DialogTransform,
  type ReferencePoint,
  referencePointCoords,
} from './transform-system';

export type TransformTool = 'rotate' | 'reflect' | 'scale' | 'shear';

export type GestureResult<T> = { ok: true; value: T } | { ok: false; reason: string };

const ok = <T>(value: T): GestureResult<T> => ({ ok: true, value });
const refuse = <T>(reason: string): GestureResult<T> => ({ ok: false, reason });

const finiteVec = (v: Vec): boolean => Number.isFinite(v.x) && Number.isFinite(v.y);
const finiteRect = (r: Rect): boolean =>
  Number.isFinite(r.x) &&
  Number.isFinite(r.y) &&
  Number.isFinite(r.width) &&
  Number.isFinite(r.height) &&
  r.width >= 0 &&
  r.height >= 0;

const REFERENCE_POINTS: ReferencePoint[] = [0, 1, 2, 3, 4, 5, 6, 7, 8];

/** Snap a value to the nearest multiple of `step` (Shift-constrain). */
const snapStep = (value: number, step: number): number => Math.round(value / step) * step;

/** Normalise degrees to (-180, 180]. */
function normaliseSigned(degrees: number): number {
  const wrapped = ((degrees % 360) + 360) % 360;
  return wrapped > 180 ? wrapped - 360 : wrapped;
}

export interface ResolvedPivot {
  pivot: Vec;
  /** Reference point the click snapped to, or null for a free pivot. */
  snappedTo: ReferencePoint | null;
}

/**
 * Resolve an Alt-click pivot: snap to the nearest of the selection's
 * nine reference points when within `snapThreshold` points (inclusive,
 * ties to the lowest index), otherwise keep the click as a free pivot.
 * Without bounds there is nothing to snap to.
 */
export function resolveToolPivot(
  click: Vec,
  bounds?: Rect | null,
  snapThreshold = 6,
): GestureResult<ResolvedPivot> {
  if (!finiteVec(click)) return refuse('pivot click must be finite');
  if (!Number.isFinite(snapThreshold) || snapThreshold < 0)
    return refuse('snap threshold must be a finite non-negative number');
  if (bounds == null) return ok({ pivot: { ...click }, snappedTo: null });
  if (!finiteRect(bounds)) return refuse('selection bounds must be finite with non-negative size');
  let best: { point: ReferencePoint; coords: Vec; distance: number } | null = null;
  for (const point of REFERENCE_POINTS) {
    const coords = referencePointCoords(bounds, point);
    const distance = Math.hypot(click.x - coords.x, click.y - coords.y);
    if (distance <= snapThreshold && (best === null || distance < best.distance))
      best = { point, coords, distance };
  }
  return best
    ? ok({ pivot: best.coords, snappedTo: best.point })
    : ok({ pivot: { ...click }, snappedTo: null });
}

export interface AltClickDialog {
  tool: TransformTool;
  pivot: Vec;
  snappedTo: ReferencePoint | null;
  copy: boolean;
  /** Dialog defaults for the tool, ready for `applyDialogTransform`. */
  spec: DialogTransform;
}

const DIALOG_DEFAULTS: Record<TransformTool, DialogTransform> = {
  rotate: { kind: 'rotate', angle: 0 },
  reflect: { kind: 'reflect', axis: 'vertical' },
  scale: { kind: 'scale', scaleX: 100, scaleY: 100 },
  shear: { kind: 'shear', angle: 0, axis: 'horizontal' },
};

/**
 * Alt-click with a transform tool: the click becomes the absolute
 * pivot (snapped per `resolveToolPivot`) and the tool's dialog opens
 * with its defaults. `copy` mirrors the dialog's Copy button choice.
 */
export function altClickTransformDialog(
  tool: TransformTool,
  click: Vec,
  bounds?: Rect | null,
  options: { snapThreshold?: number; copy?: boolean } = {},
): GestureResult<AltClickDialog> {
  const resolved = resolveToolPivot(click, bounds, options.snapThreshold ?? 6);
  if (!resolved.ok) return resolved;
  return ok({
    tool,
    pivot: resolved.value.pivot,
    snappedTo: resolved.value.snappedTo,
    copy: options.copy ?? false,
    spec: { ...DIALOG_DEFAULTS[tool] },
  });
}

/**
 * Rotate-tool drag: signed angle swept around the pivot, in the same
 * convention as `rotateMatrix` (positive turns clockwise on screen).
 * Shift constrains to 15° steps.
 */
export function rotateDrag(
  pivot: Vec,
  start: Vec,
  end: Vec,
  options: { constrain?: boolean } = {},
): GestureResult<{ pivot: Vec; angle: number; spec: DialogTransform }> {
  if (!finiteVec(pivot) || !finiteVec(start) || !finiteVec(end))
    return refuse('rotate drag points must be finite');
  const from = { x: start.x - pivot.x, y: start.y - pivot.y };
  const to = { x: end.x - pivot.x, y: end.y - pivot.y };
  if (from.x === 0 && from.y === 0) return refuse('rotate drag cannot start on the pivot');
  if (to.x === 0 && to.y === 0) return refuse('rotate drag cannot end on the pivot');
  const swept = ((Math.atan2(to.y, to.x) - Math.atan2(from.y, from.x)) * 180) / Math.PI;
  const angle = normaliseSigned(options.constrain ? snapStep(swept, 15) : swept);
  return ok({ pivot: { ...pivot }, angle, spec: { kind: 'rotate', angle } });
}

export interface ReflectAxisDrag {
  /** Axis origin: the drag start, as in Illustrator. */
  pivot: Vec;
  axis: 'horizontal' | 'vertical' | 'angle';
  /** Axis line angle in degrees, normalised to [0, 180). */
  angle: number;
  spec: DialogTransform;
}

/**
 * Reflect-tool drag: the drag line is the mirror axis. Near-horizontal
 * and near-vertical axes (within 0.5°) classify as the dialog's
 * Horizontal/Vertical choices with the angle snapped exact; anything
 * else is an angled axis. Shift constrains the axis to 45° steps.
 */
export function reflectAxisDrag(
  start: Vec,
  end: Vec,
  options: { constrain?: boolean } = {},
): GestureResult<ReflectAxisDrag> {
  if (!finiteVec(start) || !finiteVec(end)) return refuse('reflect drag points must be finite');
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (dx === 0 && dy === 0) return refuse('reflect axis drag needs a non-zero length');
  let angle = ((Math.atan2(dy, dx) * 180) / Math.PI) % 180;
  if (angle < 0) angle += 180;
  if (options.constrain) angle = snapStep(angle, 45) % 180;
  const near = (target: number) =>
    Math.min(Math.abs(angle - target), 180 - Math.abs(angle - target)) <= 0.5;
  if (near(0))
    return ok({
      pivot: { ...start },
      axis: 'horizontal',
      angle: 0,
      spec: { kind: 'reflect', axis: 'horizontal' },
    });
  if (near(90))
    return ok({
      pivot: { ...start },
      axis: 'vertical',
      angle: 90,
      spec: { kind: 'reflect', axis: 'vertical' },
    });
  return ok({
    pivot: { ...start },
    axis: 'angle',
    angle,
    spec: { kind: 'reflect', axis: 'angle', angle },
  });
}

/**
 * Scale-tool drag: per-axis percent factors from the pointer's offset
 * from the pivot, signed so dragging across the pivot flips the
 * artwork. An axis the drag starts on (zero offset) takes the other
 * axis's factor. Shift (`uniform`) scales by the distance ratio on
 * both axes, signed by whether the drag crossed the pivot.
 */
export function scaleDrag(
  pivot: Vec,
  start: Vec,
  end: Vec,
  options: { uniform?: boolean } = {},
): GestureResult<{ pivot: Vec; scaleX: number; scaleY: number; spec: DialogTransform }> {
  if (!finiteVec(pivot) || !finiteVec(start) || !finiteVec(end))
    return refuse('scale drag points must be finite');
  const from = { x: start.x - pivot.x, y: start.y - pivot.y };
  const to = { x: end.x - pivot.x, y: end.y - pivot.y };
  if (from.x === 0 && from.y === 0) return refuse('scale drag cannot start on the pivot');
  if (to.x === 0 && to.y === 0) return refuse('scale drag cannot end on the pivot (zero scale)');
  let scaleX: number;
  let scaleY: number;
  if (options.uniform) {
    const ratio = Math.hypot(to.x, to.y) / Math.hypot(from.x, from.y);
    const signed = from.x * to.x + from.y * to.y < 0 ? -ratio : ratio;
    scaleX = signed * 100;
    scaleY = signed * 100;
  } else {
    scaleX = from.x !== 0 ? (to.x / from.x) * 100 : (to.y / from.y) * 100;
    scaleY = from.y !== 0 ? (to.y / from.y) * 100 : (to.x / from.x) * 100;
  }
  return ok({
    pivot: { ...pivot },
    scaleX,
    scaleY,
    spec: { kind: 'scale', scaleX, scaleY },
  });
}

/**
 * Shear-tool drag: the pointer's travel along the shear direction over
 * its distance from the pivot gives the shear factor, matching
 * `shearMatrix` (horizontal shear shifts x in proportion to the
 * y-distance from the pivot). Shift constrains to 15° steps. A drag
 * starting on the pivot's shear axis, or shearing to 89° or beyond,
 * refuses by name instead of producing a degenerate matrix.
 */
export function shearDrag(
  pivot: Vec,
  start: Vec,
  end: Vec,
  options: { axis?: 'horizontal' | 'vertical'; constrain?: boolean } = {},
): GestureResult<{
  pivot: Vec;
  angle: number;
  axis: 'horizontal' | 'vertical';
  spec: DialogTransform;
}> {
  if (!finiteVec(pivot) || !finiteVec(start) || !finiteVec(end))
    return refuse('shear drag points must be finite');
  const axis = options.axis ?? 'horizontal';
  const distance = axis === 'horizontal' ? start.y - pivot.y : start.x - pivot.x;
  if (distance === 0) return refuse(`shear drag cannot start on the pivot's ${axis} axis`);
  const travel = axis === 'horizontal' ? end.x - start.x : end.y - start.y;
  const raw = (Math.atan(travel / distance) * 180) / Math.PI;
  const angle = options.constrain ? snapStep(raw, 15) : raw;
  if (Math.abs(angle) >= 89) return refuse('shear angle must stay below 89 degrees');
  return ok({ pivot: { ...pivot }, angle, axis, spec: { kind: 'shear', angle, axis } });
}
