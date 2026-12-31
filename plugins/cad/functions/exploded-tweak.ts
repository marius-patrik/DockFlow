import { explodedOffsets } from './viewport-interaction';
import type { CadVec3 } from './viewport-types';

/**
 * Manual exploded-view tweaks (Fusion parity §8): a component in an
 * exploded view is dragged along one axis, in a plane, or freely on
 * top of its auto-explode offset, with optional snap increment and
 * maximum travel, and trail lines back to its assembled centre
 * (straight, or axis-aligned elbows). Pure and fail-closed; any
 * invalid tweak refuses the whole resolution by name rather than
 * silently dropping it, so the viewport never shows a half-applied
 * tweak set. Shared by the panel and agents via
 * `cad.viewport.explodeTweak` (auto-MCP); viewport drag handles
 * remain the UI layer on top of this engine.
 */

export type ExplodedTweakMode = 'axis' | 'plane' | 'free';
export type ExplodedTrailStyle = 'straight' | 'axis' | 'none';

export interface ExplodedTweakComponent {
  id: string;
  centre: CadVec3;
  /** Grounded/pinned components refuse tweaks by name. */
  grounded?: boolean | undefined;
}

export interface ExplodedTweak {
  componentId: string;
  /** Drag vector in mm, before the mode constraint is applied. */
  delta: CadVec3;
  mode?: ExplodedTweakMode | undefined;
  /** Axis for `axis` mode, plane normal for `plane` mode. Default 'z'. */
  axis?: 'x' | 'y' | 'z' | CadVec3 | undefined;
  /** Snap increment in mm (along the axis, else per component). */
  snapMm?: number | undefined;
  /** Maximum total offset magnitude in mm; excess is scaled back. */
  maxDistanceMm?: number | undefined;
}

export interface ExplodedTweakOptions {
  /** Auto-explode factor the tweaks compose on top of. Default 0. */
  factor?: number | undefined;
  /** Pre-existing manual offsets; they replace the auto offset. */
  manual?: Record<string, CadVec3> | undefined;
  trailStyle?: ExplodedTrailStyle | undefined;
  /** Trails shorter than this are omitted. Default 0.01mm. */
  minTrailMm?: number | undefined;
}

export interface ExplodedTweakError {
  code:
    | 'unknown-component'
    | 'duplicate-component'
    | 'duplicate-tweak'
    | 'grounded-component'
    | 'non-finite'
    | 'zero-axis'
    | 'invalid-snap'
    | 'invalid-max-distance'
    | 'invalid-factor';
  componentId?: string | undefined;
  message: string;
}

export interface ExplodedTrail {
  componentId: string;
  /** Polyline from assembled centre to exploded centre. */
  points: CadVec3[];
  lengthMm: number;
}

export interface AppliedExplodedTweak {
  componentId: string;
  mode: ExplodedTweakMode;
  /** Constrained drag actually applied, after snapping. */
  appliedDelta: CadVec3;
  offset: CadVec3;
  distanceMm: number;
  snapped: boolean;
  clamped: boolean;
}

export interface ExplodedTweakResolution {
  ok: boolean;
  errors: ExplodedTweakError[];
  /** Final offset per component id (auto/manual + tweak). Empty on refusal. */
  offsets: Record<string, CadVec3>;
  /** Exploded centre per component id. Empty on refusal. */
  centres: Record<string, CadVec3>;
  trails: ExplodedTrail[];
  applied: AppliedExplodedTweak[];
}

const AXES: Record<'x' | 'y' | 'z', CadVec3> = {
  x: [1, 0, 0],
  y: [0, 1, 0],
  z: [0, 0, 1],
};

const finite3 = (value: CadVec3): boolean => value.every((entry) => Number.isFinite(entry));
const add = (a: CadVec3, b: CadVec3): CadVec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: CadVec3, factor: number): CadVec3 => [
  a[0] * factor,
  a[1] * factor,
  a[2] * factor,
];
const dot = (a: CadVec3, b: CadVec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const length = (a: CadVec3): number => Math.hypot(a[0], a[1], a[2]);
const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;
const clean = (a: CadVec3): CadVec3 => [round6(a[0]) + 0, round6(a[1]) + 0, round6(a[2]) + 0];

export function explodedTweakCatalogue(): {
  modes: ExplodedTweakMode[];
  trailStyles: ExplodedTrailStyle[];
  axes: Array<'x' | 'y' | 'z'>;
} {
  return {
    modes: ['axis', 'plane', 'free'],
    trailStyles: ['straight', 'axis', 'none'],
    axes: ['x', 'y', 'z'],
  };
}

function axisVector(
  axis: ExplodedTweak['axis'],
): { vector: CadVec3 } | { error: 'zero-axis' | 'non-finite' } {
  if (axis === undefined) return { vector: AXES.z };
  if (typeof axis === 'string') return { vector: AXES[axis] };
  if (!finite3(axis)) return { error: 'non-finite' };
  const magnitude = length(axis);
  if (magnitude < 1e-9) return { error: 'zero-axis' };
  return { vector: scale(axis, 1 / magnitude) };
}

/** Constrain a drag vector by mode, then snap. Pure geometry. */
export function constrainExplodedDelta(
  delta: CadVec3,
  mode: ExplodedTweakMode,
  axis: CadVec3,
  snapMm?: number,
): { delta: CadVec3; snapped: boolean } {
  let constrained: CadVec3;
  if (mode === 'axis') {
    constrained = scale(axis, dot(delta, axis));
  } else if (mode === 'plane') {
    const normal = scale(axis, dot(delta, axis));
    constrained = [delta[0] - normal[0], delta[1] - normal[1], delta[2] - normal[2]];
  } else {
    constrained = [...delta];
  }
  if (snapMm === undefined) return { delta: clean(constrained), snapped: false };
  let snappedDelta: CadVec3;
  if (mode === 'axis') {
    const distance = Math.round(dot(constrained, axis) / snapMm) * snapMm;
    snappedDelta = scale(axis, distance);
  } else {
    snappedDelta = [
      Math.round(constrained[0] / snapMm) * snapMm,
      Math.round(constrained[1] / snapMm) * snapMm,
      Math.round(constrained[2] / snapMm) * snapMm,
    ];
  }
  const cleaned = clean(snappedDelta);
  const snapped = cleaned.some((value, index) => value !== round6(constrained[index] ?? 0));
  return { delta: cleaned, snapped };
}

function trailFor(
  component: ExplodedTweakComponent,
  offset: CadVec3,
  style: ExplodedTrailStyle,
  minTrailMm: number,
): ExplodedTrail | null {
  if (style === 'none' || length(offset) < minTrailMm) return null;
  const from = clean(component.centre);
  const to = clean(add(component.centre, offset));
  let points: CadVec3[];
  if (style === 'straight') {
    points = [from, to];
  } else {
    // Axis-aligned elbows, x then y then z, zero-length legs dropped.
    points = [from];
    const cursor: CadVec3 = [...from];
    for (let axis = 0; axis < 3; axis++) {
      if (Math.abs(offset[axis] ?? 0) < 1e-9) continue;
      cursor[axis] = to[axis] ?? cursor[axis] ?? 0;
      points.push(clean([...cursor]));
    }
    if (points.length < 2) return null;
  }
  let lengthMm = 0;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1] ?? from;
    const b = points[index] ?? to;
    lengthMm += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  return { componentId: component.id, points, lengthMm: round6(lengthMm) };
}

interface PreparedExplodedTweak {
  tweak: ExplodedTweak;
  mode: ExplodedTweakMode;
  axis: CadVec3;
}

function indexComponents(
  components: ExplodedTweakComponent[],
  manual: Record<string, CadVec3>,
  errors: ExplodedTweakError[],
): Map<string, ExplodedTweakComponent> {
  const byId = new Map<string, ExplodedTweakComponent>();
  for (const component of components) {
    if (byId.has(component.id)) {
      errors.push({
        code: 'duplicate-component',
        componentId: component.id,
        message: `component "${component.id}" appears more than once`,
      });
    } else {
      byId.set(component.id, component);
    }
    if (!finite3(component.centre)) {
      errors.push({
        code: 'non-finite',
        componentId: component.id,
        message: `component "${component.id}" centre is not finite`,
      });
    }
  }
  for (const [id, offset] of Object.entries(manual)) {
    if (!byId.has(id)) {
      errors.push({
        code: 'unknown-component',
        componentId: id,
        message: `manual offset names unknown component "${id}"`,
      });
    } else if (!finite3(offset)) {
      errors.push({
        code: 'non-finite',
        componentId: id,
        message: `manual offset for "${id}" is not finite`,
      });
    }
  }

  return byId;
}

function validateExplodedTweaks(
  components: ExplodedTweakComponent[],
  tweaks: ExplodedTweak[],
  options: ExplodedTweakOptions,
): { errors: ExplodedTweakError[]; prepared: PreparedExplodedTweak[] } {
  const errors: ExplodedTweakError[] = [];
  const factor = options.factor ?? 0;
  if (!Number.isFinite(factor)) {
    errors.push({ code: 'invalid-factor', message: `explode factor ${factor} is not finite` });
  }
  const byId = indexComponents(components, options.manual ?? {}, errors);
  const seenTweaks = new Set<string>();
  const prepared: PreparedExplodedTweak[] = [];
  for (const tweak of tweaks) {
    const component = byId.get(tweak.componentId);
    if (!component) {
      errors.push({
        code: 'unknown-component',
        componentId: tweak.componentId,
        message: `tweak names unknown component "${tweak.componentId}"`,
      });
      continue;
    }
    if (seenTweaks.has(tweak.componentId)) {
      errors.push({
        code: 'duplicate-tweak',
        componentId: tweak.componentId,
        message: `component "${tweak.componentId}" has more than one tweak`,
      });
      continue;
    }
    seenTweaks.add(tweak.componentId);
    if (component.grounded) {
      errors.push({
        code: 'grounded-component',
        componentId: tweak.componentId,
        message: `component "${tweak.componentId}" is grounded and cannot be tweaked`,
      });
    }
    if (!finite3(tweak.delta)) {
      errors.push({
        code: 'non-finite',
        componentId: tweak.componentId,
        message: `tweak delta for "${tweak.componentId}" is not finite`,
      });
    }
    if (tweak.snapMm !== undefined && (!Number.isFinite(tweak.snapMm) || tweak.snapMm <= 0)) {
      errors.push({
        code: 'invalid-snap',
        componentId: tweak.componentId,
        message: `snap ${tweak.snapMm}mm for "${tweak.componentId}" must be positive`,
      });
    }
    if (
      tweak.maxDistanceMm !== undefined &&
      (!Number.isFinite(tweak.maxDistanceMm) || tweak.maxDistanceMm <= 0)
    ) {
      errors.push({
        code: 'invalid-max-distance',
        componentId: tweak.componentId,
        message: `max distance ${tweak.maxDistanceMm}mm for "${tweak.componentId}" must be positive`,
      });
    }
    const resolvedAxis = axisVector(tweak.axis);
    if ('error' in resolvedAxis) {
      errors.push({
        code: resolvedAxis.error,
        componentId: tweak.componentId,
        message:
          resolvedAxis.error === 'zero-axis'
            ? `tweak axis for "${tweak.componentId}" is the zero vector`
            : `tweak axis for "${tweak.componentId}" is not finite`,
      });
      continue;
    }
    prepared.push({ tweak, mode: tweak.mode ?? 'axis', axis: resolvedAxis.vector });
  }

  return { errors, prepared };
}

export function resolveExplodedTweaks(
  components: ExplodedTweakComponent[],
  tweaks: ExplodedTweak[],
  options: ExplodedTweakOptions = {},
): ExplodedTweakResolution {
  const factor = options.factor ?? 0;
  const { errors, prepared } = validateExplodedTweaks(components, tweaks, options);
  if (errors.length > 0) {
    return { ok: false, errors, offsets: {}, centres: {}, trails: [], applied: [] };
  }

  const offsets = explodedOffsets(
    components.map((component) => ({ id: component.id, centre: component.centre })),
    factor,
    options.manual ?? {},
  );
  const applied: AppliedExplodedTweak[] = [];
  for (const { tweak, mode, axis } of prepared) {
    const { delta, snapped } = constrainExplodedDelta(tweak.delta, mode, axis, tweak.snapMm);
    let offset = add(offsets[tweak.componentId] ?? [0, 0, 0], delta);
    let clamped = false;
    if (tweak.maxDistanceMm !== undefined && length(offset) > tweak.maxDistanceMm) {
      offset = scale(offset, tweak.maxDistanceMm / length(offset));
      clamped = true;
    }
    offset = clean(offset);
    offsets[tweak.componentId] = offset;
    applied.push({
      componentId: tweak.componentId,
      mode,
      appliedDelta: delta,
      offset,
      distanceMm: round6(length(offset)),
      snapped,
      clamped,
    });
  }
  for (const id of Object.keys(offsets)) {
    const offset = offsets[id];
    if (offset) offsets[id] = clean(offset);
  }

  const centres: Record<string, CadVec3> = {};
  const trails: ExplodedTrail[] = [];
  const trailStyle = options.trailStyle ?? 'straight';
  const minTrailMm =
    options.minTrailMm !== undefined &&
    Number.isFinite(options.minTrailMm) &&
    options.minTrailMm >= 0
      ? options.minTrailMm
      : 0.01;
  for (const component of components) {
    const offset = offsets[component.id] ?? [0, 0, 0];
    centres[component.id] = clean(add(component.centre, offset));
    const trail = trailFor(component, offset, trailStyle, minTrailMm);
    if (trail) trails.push(trail);
  }
  return { ok: true, errors: [], offsets, centres, trails, applied };
}
