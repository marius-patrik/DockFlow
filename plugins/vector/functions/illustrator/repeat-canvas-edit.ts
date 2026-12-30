/**
 * Repeat on-canvas controls engine (parity §14, PLAN row 40).
 *
 * `repeatTransforms` (containers) evaluates Radial/Grid/Mirror instances
 * from a `RepeatSpec`, and the Effects panel edits the spec numerically.
 * What a canvas overlay still needs is the interaction layer: where every
 * control handle sits (including count and grid rows/columns, which the
 * earlier slice-26 geometry in transform-system could draw but not drag),
 * what a pointer press grabs, dragging each handle back to a validated
 * spec, keyboard nudging, and the guide geometry (radial circle/sweep,
 * grid extent, mirror axis) drawn under the handles. Pure and shared
 * client/server; the canvas only renders the overlay and forwards
 * pointer positions.
 *
 * Geometry follows evaluation semantics exactly: radial instance `i`
 * sits at centre + R(sweepStep·i)·(radius, 0), grid instances step by
 * (width+spacingX, height+spacingY), and the mirror axis is the line
 * through centre + normal(angle)·mirrorOffset in direction `angle`
 * (offset displaces the axis sideways, never along itself).
 */

import type { Rect } from './artboard-view';
import type {
  RepeatSpec,
  Vec,
} from './model';
export type RepeatHandleRole =
  'count' | 'radius' | 'angle' | 'rows' | 'columns' | 'spacing-x' | 'spacing-y' | 'axis' | 'offset';

export interface RepeatCanvasHandle {
  id: RepeatHandleRole;
  role: RepeatHandleRole;
  point: Vec;
  /** Current spec value the handle controls (count, degrees, points…). */
  value: number;
}

export interface RepeatModifiers {
  /** Snap angles to 15°, lengths to 10pt, discrete counts in steps of 5. */
  shift?: boolean | undefined;
}

export type RepeatEditResult = { ok: true; spec: RepeatSpec } | { ok: false; refusal: string };

const ok = (spec: RepeatSpec): RepeatEditResult => ({ ok: true, spec });
const refuse = (refusal: string): RepeatEditResult => ({ ok: false, refusal });

/** Caps keep a stray drag from materialising an unbounded instance set. */
export const MAX_REPEAT_COUNT = 1000;
export const MAX_REPEAT_ROWS = 500;
export const MAX_REPEAT_COLUMNS = 500;
export const MAX_REPEAT_INSTANCES = 10000;

/** Horizontal points per radial count step on the count handle track. */
const COUNT_STEP = 12;
const HANDLE_GAP = 16;

const finite = (n: number): boolean => Number.isFinite(n);
const finiteVec = (v: Vec): boolean => finite(v.x) && finite(v.y);
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));
const centreOf = (bounds: Rect): Vec => ({
  x: bounds.x + bounds.width / 2,
  y: bounds.y + bounds.height / 2,
});
const dirOf = (angleDeg: number): Vec => {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: Math.cos(rad), y: Math.sin(rad) };
};
/** Axis normal: direction rotated +90°, the mirror-offset direction. */
const normalOf = (angleDeg: number): Vec => dirOf(angleDeg + 90);
const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });

/** Normalize to (-180, 180]. */
const normalizeAngle = (angle: number): number => {
  let a = angle % 360;
  if (a <= -180) a += 360;
  if (a > 180) a -= 360;
  return a;
};

/** Normalize a radial sweep to (0, 360]; east (0°) means a full circle. */
const normalizeSweep = (angle: number): number => {
  const a = ((angle % 360) + 360) % 360;
  return a === 0 ? 360 : a;
};

const snap = (value: number, step: number): number => Math.round(value / step) * step;

/**
 * Named refusal for a spec evaluation cannot honour, else null. Only
 * structural problems refuse: non-finite fields, non-integer or
 * out-of-range discrete counts, and instance-count overflow. Radius,
 * spacing and offset may be any finite value (the panel allows them).
 */
export function validateRepeatSpec(spec: RepeatSpec): string | null {
  const fields = [
    spec.count,
    spec.radius,
    spec.angle,
    spec.rows,
    spec.columns,
    spec.spacingX,
    spec.spacingY,
    spec.mirrorOffset,
  ];
  if (!fields.every(finite)) return 'non-finite-repeat-spec';
  if (!Number.isInteger(spec.count) || spec.count < 1) return 'invalid-repeat-count';
  if (spec.count > MAX_REPEAT_COUNT) return 'repeat-count-too-large';
  if (!Number.isInteger(spec.rows) || spec.rows < 1) return 'invalid-repeat-rows';
  if (!Number.isInteger(spec.columns) || spec.columns < 1) return 'invalid-repeat-columns';
  if (spec.rows > MAX_REPEAT_ROWS || spec.columns > MAX_REPEAT_COLUMNS) {
    return 'repeat-grid-too-large';
  }
  if (spec.mode === 'grid' && spec.rows * spec.columns > MAX_REPEAT_INSTANCES) {
    return 'repeat-instance-overflow';
  }
  return null;
}

/** Instance count evaluation will materialise for this spec. */
export function repeatInstanceCount(spec: RepeatSpec): number {
  switch (spec.mode) {
    case 'radial':
      return Math.max(1, Math.round(spec.count));
    case 'grid':
      return Math.max(1, Math.round(spec.rows)) * Math.max(1, Math.round(spec.columns));
    case 'mirror':
      return 2;
  }
}

/** Per-instance rotation (degrees) for radial; 0 for grid/mirror source. */
function radialStep(spec: RepeatSpec): number {
  const count = Math.max(1, Math.round(spec.count));
  if (count === 1) return 0;
  return spec.angle / (spec.angle >= 360 ? count : count - 1);
}

export interface RepeatInstance {
  index: number;
  centre: Vec;
  /** Axis-aligned bounds of the (possibly rotated/reflected) instance. */
  bounds: Rect;
  /** Instance rotation in degrees (radial only; mirror reports axis). */
  angle: number;
}

const aabbOf = (points: Vec[]): Rect => {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};

const cornersOf = (bounds: Rect): Vec[] => [
  { x: bounds.x, y: bounds.y },
  { x: bounds.x + bounds.width, y: bounds.y },
  { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
  { x: bounds.x, y: bounds.y + bounds.height },
];

/** Reflect a point across the mirror axis line. */
export function reflectAcrossRepeatAxis(spec: RepeatSpec, bounds: Rect, point: Vec): Vec {
  const centre = centreOf(bounds);
  const dir = dirOf(spec.angle);
  const axisPoint = add(centre, scale(normalOf(spec.angle), spec.mirrorOffset));
  const rel = { x: point.x - axisPoint.x, y: point.y - axisPoint.y };
  const along = rel.x * dir.x + rel.y * dir.y;
  const foot = add(axisPoint, scale(dir, along));
  return { x: 2 * foot.x - point.x, y: 2 * foot.y - point.y };
}

/**
 * Instance centres/bounds exactly as `repeatTransforms` places them,
 * capped at MAX_REPEAT_INSTANCES entries (`truncated` reports the cap).
 */
export function repeatInstances(
  spec: RepeatSpec,
  bounds: Rect,
): { instances: RepeatInstance[]; truncated: boolean } {
  const centre = centreOf(bounds);
  const total = repeatInstanceCount(spec);
  const capped = Math.min(total, MAX_REPEAT_INSTANCES);
  const instances: RepeatInstance[] = [];
  if (spec.mode === 'grid') {
    const columns = Math.max(1, Math.round(spec.columns));
    for (let index = 0; index < capped; index++) {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const dx = col * (bounds.width + spec.spacingX);
      const dy = row * (bounds.height + spec.spacingY);
      instances.push({
        index,
        centre: { x: centre.x + dx, y: centre.y + dy },
        bounds: { ...bounds, x: bounds.x + dx, y: bounds.y + dy },
        angle: 0,
      });
    }
  } else if (spec.mode === 'mirror') {
    instances.push({ index: 0, centre, bounds: { ...bounds }, angle: 0 });
    const reflected = cornersOf(bounds).map((p) => reflectAcrossRepeatAxis(spec, bounds, p));
    instances.push({
      index: 1,
      centre: reflectAcrossRepeatAxis(spec, bounds, centre),
      bounds: aabbOf(reflected),
      angle: spec.angle,
    });
  } else {
    const step = radialStep(spec);
    // Evaluation treats radius <= 0 as rotate-in-place (no shift).
    const radius = Math.max(spec.radius, 0);
    for (let index = 0; index < capped; index++) {
      const angle = step * index;
      const instanceCentre = add(centre, scale(dirOf(angle), radius));
      const rotated = cornersOf(bounds).map((corner) => {
        const rel = { x: corner.x - centre.x, y: corner.y - centre.y };
        const rad = (angle * Math.PI) / 180;
        const rotatedRel = {
          x: rel.x * Math.cos(rad) - rel.y * Math.sin(rad),
          y: rel.x * Math.sin(rad) + rel.y * Math.cos(rad),
        };
        return add(instanceCentre, rotatedRel);
      });
      instances.push({
        index,
        centre: instanceCentre,
        bounds: aabbOf(rotated),
        angle,
      });
    }
  }
  return { instances, truncated: total > capped };
}

export type RepeatGuide =
  | {
      kind: 'radial-circle';
      centre: Vec;
      radius: number;
      /** Sweep start (east) and end points on the guide circle. */
      sweepFrom: Vec;
      sweepTo: Vec;
    }
  | { kind: 'grid-extent'; rect: Rect; columnLines: number[]; rowLines: number[] }
  | { kind: 'mirror-axis'; from: Vec; to: Vec; axisPoint: Vec };

export interface RepeatOverlay {
  mode: RepeatSpec['mode'];
  centre: Vec;
  handles: RepeatCanvasHandle[];
  instances: RepeatInstance[];
  truncated: boolean;
  guide: RepeatGuide;
  /** Validation refusal for the spec, or null when it evaluates cleanly. */
  refusal: string | null;
}

const handle = (role: RepeatHandleRole, point: Vec, value: number): RepeatCanvasHandle => ({
  id: role,
  role,
  point,
  value,
});

/** Display radius for radial guides/handles when the spec radius is 0. */
const displayRadius = (spec: RepeatSpec, bounds: Rect): number =>
  spec.radius > 0 ? spec.radius : Math.max(bounds.width, bounds.height, 1);

/** Every control handle for the spec's mode, at its drag-inverse position. */
export function repeatCanvasHandles(spec: RepeatSpec, bounds: Rect): RepeatCanvasHandle[] {
  const centre = centreOf(bounds);
  switch (spec.mode) {
    case 'radial': {
      const radius = displayRadius(spec, bounds);
      return [
        handle('radius', { x: centre.x + radius, y: centre.y }, spec.radius),
        handle('angle', add(centre, scale(dirOf(spec.angle), radius)), normalizeSweep(spec.angle)),
        handle(
          'count',
          {
            x: bounds.x + (Math.max(1, Math.round(spec.count)) - 1) * COUNT_STEP,
            y: bounds.y - HANDLE_GAP,
          },
          spec.count,
        ),
      ];
    }
    case 'grid': {
      const extentX = bounds.x + spec.columns * bounds.width + (spec.columns - 1) * spec.spacingX;
      const extentY = bounds.y + spec.rows * bounds.height + (spec.rows - 1) * spec.spacingY;
      return [
        handle(
          'spacing-x',
          { x: bounds.x + bounds.width + spec.spacingX, y: centre.y },
          spec.spacingX,
        ),
        handle(
          'spacing-y',
          { x: centre.x, y: bounds.y + bounds.height + spec.spacingY },
          spec.spacingY,
        ),
        handle('columns', { x: extentX, y: centre.y }, spec.columns),
        handle('rows', { x: centre.x, y: extentY }, spec.rows),
      ];
    }
    case 'mirror': {
      const dir = dirOf(spec.angle);
      const axisPoint = add(centre, scale(normalOf(spec.angle), spec.mirrorOffset));
      const half = Math.hypot(bounds.width, bounds.height) / 2 + HANDLE_GAP;
      return [
        handle('offset', axisPoint, spec.mirrorOffset),
        handle('axis', add(axisPoint, scale(dir, half)), spec.angle),
      ];
    }
  }
}

function repeatGuide(spec: RepeatSpec, bounds: Rect): RepeatGuide {
  const centre = centreOf(bounds);
  switch (spec.mode) {
    case 'radial': {
      const radius = displayRadius(spec, bounds);
      return {
        kind: 'radial-circle',
        centre,
        radius,
        sweepFrom: add(centre, scale(dirOf(0), radius)),
        sweepTo: add(centre, scale(dirOf(spec.angle), radius)),
      };
    }
    case 'grid': {
      const width = spec.columns * bounds.width + (spec.columns - 1) * spec.spacingX;
      const height = spec.rows * bounds.height + (spec.rows - 1) * spec.spacingY;
      const columnLines: number[] = [];
      for (let col = 1; col < spec.columns; col++) {
        columnLines.push(bounds.x + col * (bounds.width + spec.spacingX) - spec.spacingX / 2);
      }
      const rowLines: number[] = [];
      for (let row = 1; row < spec.rows; row++) {
        rowLines.push(bounds.y + row * (bounds.height + spec.spacingY) - spec.spacingY / 2);
      }
      return {
        kind: 'grid-extent',
        rect: { x: bounds.x, y: bounds.y, width, height },
        columnLines,
        rowLines,
      };
    }
    case 'mirror': {
      const dir = dirOf(spec.angle);
      const axisPoint = add(centre, scale(normalOf(spec.angle), spec.mirrorOffset));
      const half = Math.hypot(bounds.width, bounds.height) / 2 + HANDLE_GAP;
      return {
        kind: 'mirror-axis',
        from: add(axisPoint, scale(dir, -half)),
        to: add(axisPoint, scale(dir, half)),
        axisPoint,
      };
    }
  }
}

/** Full overlay geometry a canvas draws for a repeat group. */
export function repeatOverlay(spec: RepeatSpec, bounds: Rect): RepeatOverlay {
  const { instances, truncated } = repeatInstances(spec, bounds);
  return {
    mode: spec.mode,
    centre: centreOf(bounds),
    handles: repeatCanvasHandles(spec, bounds),
    instances,
    truncated,
    guide: repeatGuide(spec, bounds),
    refusal: validateRepeatSpec(spec),
  };
}

/** Nearest handle within `tolerance` points of the pointer, else null. */
export function hitTestRepeatHandle(
  spec: RepeatSpec,
  bounds: Rect,
  point: Vec,
  tolerance = 6,
): RepeatCanvasHandle | null {
  if (!finiteVec(point) || !finite(tolerance) || tolerance < 0) return null;
  let best: RepeatCanvasHandle | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const candidate of repeatCanvasHandles(spec, bounds)) {
    const dist = Math.hypot(candidate.point.x - point.x, candidate.point.y - point.y);
    if (dist <= tolerance && dist < bestDist) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

const MODE_HANDLES: Record<RepeatSpec['mode'], RepeatHandleRole[]> = {
  radial: ['count', 'radius', 'angle'],
  grid: ['rows', 'columns', 'spacing-x', 'spacing-y'],
  mirror: ['axis', 'offset'],
};

const ALL_HANDLES: RepeatHandleRole[] = [
  'count',
  'radius',
  'angle',
  'rows',
  'columns',
  'spacing-x',
  'spacing-y',
  'axis',
  'offset',
];

const discreteDrag = (raw: number, shift: boolean, max: number): number => {
  const stepped = shift ? snap(raw, 5) : Math.round(raw);
  return clamp(stepped, 1, max);
};

/**
 * Drag a handle to `to`, returning the whole next spec. Discrete handles
 * (count/rows/columns) clamp into range; angle/axis drags on the centre
 * refuse by name instead of guessing a direction.
 */
export function dragRepeatHandle(
  spec: RepeatSpec,
  bounds: Rect,
  handleId: string,
  to: Vec,
  modifiers: RepeatModifiers = {},
): RepeatEditResult {
  const invalid = validateRepeatSpec(spec);
  if (invalid) return refuse(invalid);
  if (!finiteVec(to)) return refuse('non-finite-point');
  if (!finiteVec(centreOf(bounds)) || !finite(bounds.width) || !finite(bounds.height)) {
    return refuse('non-finite-bounds');
  }
  if (!ALL_HANDLES.includes(handleId as RepeatHandleRole)) return refuse('unknown-handle');
  const role = handleId as RepeatHandleRole;
  if (!MODE_HANDLES[spec.mode].includes(role)) return refuse('handle-not-in-mode');
  const shift = modifiers.shift === true;
  const centre = centreOf(bounds);
  let next: RepeatSpec;
  switch (role) {
    case 'count':
      next = {
        ...spec,
        count: discreteDrag(1 + (to.x - bounds.x) / COUNT_STEP, shift, MAX_REPEAT_COUNT),
      };
      break;
    case 'radius': {
      const raw = Math.hypot(to.x - centre.x, to.y - centre.y);
      next = { ...spec, radius: Math.max(0, shift ? snap(raw, 10) : raw) };
      break;
    }
    case 'angle': {
      const rel = { x: to.x - centre.x, y: to.y - centre.y };
      if (Math.hypot(rel.x, rel.y) < 1e-9) return refuse('drag-on-centre');
      const raw = (Math.atan2(rel.y, rel.x) * 180) / Math.PI;
      next = { ...spec, angle: normalizeSweep(shift ? snap(raw, 15) : raw) };
      break;
    }
    case 'columns': {
      const pitch = bounds.width + spec.spacingX;
      if (pitch <= 0) return refuse('degenerate-grid-pitch');
      next = {
        ...spec,
        columns: discreteDrag((to.x - bounds.x + spec.spacingX) / pitch, shift, MAX_REPEAT_COLUMNS),
      };
      break;
    }
    case 'rows': {
      const pitch = bounds.height + spec.spacingY;
      if (pitch <= 0) return refuse('degenerate-grid-pitch');
      next = {
        ...spec,
        rows: discreteDrag((to.y - bounds.y + spec.spacingY) / pitch, shift, MAX_REPEAT_ROWS),
      };
      break;
    }
    case 'spacing-x': {
      const raw = to.x - (bounds.x + bounds.width);
      next = { ...spec, spacingX: Math.max(0, shift ? snap(raw, 10) : raw) };
      break;
    }
    case 'spacing-y': {
      const raw = to.y - (bounds.y + bounds.height);
      next = { ...spec, spacingY: Math.max(0, shift ? snap(raw, 10) : raw) };
      break;
    }
    case 'offset': {
      const normal = normalOf(spec.angle);
      const raw = (to.x - centre.x) * normal.x + (to.y - centre.y) * normal.y;
      next = { ...spec, mirrorOffset: shift ? snap(raw, 10) : raw };
      break;
    }
    case 'axis': {
      const axisPoint = add(centre, scale(normalOf(spec.angle), spec.mirrorOffset));
      const rel = { x: to.x - axisPoint.x, y: to.y - axisPoint.y };
      if (Math.hypot(rel.x, rel.y) < 1e-9) return refuse('drag-on-axis-point');
      const raw = (Math.atan2(rel.y, rel.x) * 180) / Math.PI;
      next = { ...spec, angle: normalizeAngle(shift ? snap(raw, 15) : raw) };
      break;
    }
  }
  const nextInvalid = validateRepeatSpec(next);
  return nextInvalid ? refuse(nextInvalid) : ok(next);
}

/**
 * Keyboard nudge of one handle value by `steps` (Shift multiplies the
 * step: ×5 discrete, 15° angles, 10pt lengths). Refuses at the floor /
 * ceiling instead of silently staying put.
 */
export function nudgeRepeatHandle(
  spec: RepeatSpec,
  handleId: string,
  steps: number,
  modifiers: RepeatModifiers = {},
): RepeatEditResult {
  const invalid = validateRepeatSpec(spec);
  if (invalid) return refuse(invalid);
  if (!finite(steps) || steps === 0) return refuse('zero-nudge');
  if (!ALL_HANDLES.includes(handleId as RepeatHandleRole)) return refuse('unknown-handle');
  const role = handleId as RepeatHandleRole;
  if (!MODE_HANDLES[spec.mode].includes(role)) return refuse('handle-not-in-mode');
  const shift = modifiers.shift === true;
  const discrete = steps * (shift ? 5 : 1);
  const length = steps * (shift ? 10 : 1);
  const degrees = steps * (shift ? 15 : 1);
  let next: RepeatSpec;
  switch (role) {
    case 'count':
      next = { ...spec, count: clamp(spec.count + discrete, 1, MAX_REPEAT_COUNT) };
      if (next.count === spec.count) return refuse(discrete > 0 ? 'at-maximum' : 'at-minimum');
      break;
    case 'rows':
      next = { ...spec, rows: clamp(spec.rows + discrete, 1, MAX_REPEAT_ROWS) };
      if (next.rows === spec.rows) return refuse(discrete > 0 ? 'at-maximum' : 'at-minimum');
      break;
    case 'columns':
      next = { ...spec, columns: clamp(spec.columns + discrete, 1, MAX_REPEAT_COLUMNS) };
      if (next.columns === spec.columns) {
        return refuse(discrete > 0 ? 'at-maximum' : 'at-minimum');
      }
      break;
    case 'radius':
      next = { ...spec, radius: Math.max(0, spec.radius + length) };
      if (next.radius === spec.radius) return refuse('at-minimum');
      break;
    case 'spacing-x':
      next = { ...spec, spacingX: Math.max(0, spec.spacingX + length) };
      if (next.spacingX === spec.spacingX) return refuse('at-minimum');
      break;
    case 'spacing-y':
      next = { ...spec, spacingY: Math.max(0, spec.spacingY + length) };
      if (next.spacingY === spec.spacingY) return refuse('at-minimum');
      break;
    case 'offset':
      next = { ...spec, mirrorOffset: spec.mirrorOffset + length };
      break;
    case 'angle':
      next = { ...spec, angle: normalizeSweep(spec.angle + degrees) };
      break;
    case 'axis':
      next = { ...spec, angle: normalizeAngle(spec.angle + degrees) };
      break;
  }
  const nextInvalid = validateRepeatSpec(next);
  return nextInvalid ? refuse(nextInvalid) : ok(next);
}
