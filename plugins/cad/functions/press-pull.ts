/**
 * Press-pull direct-edit resolution (Fusion parity §4: face offset,
 * fillet radius, hole diameter). Pure engine shared by the panel, the
 * cad.modify.pressPull procedure (auto-MCP) and tests; it resolves a
 * drag (or an absolute typed value) into the owning feature's patch
 * plus named refusals, so a viewport drag, a typed dimension and an
 * agent call all land on the same numbers. Units mm. Fail-closed:
 * junk, ambiguity and out-of-limit values refuse by name, nothing is
 * silently clamped. Viewport face picking remains panel work.
 */

export type PressPullTarget = 'face' | 'fillet' | 'hole';

export const PRESS_PULL_TARGETS: PressPullTarget[] = ['face', 'fillet', 'hole'];

export interface PressPullInput {
  target: PressPullTarget;
  /** Current value: face offset distance, fillet radius, hole diameter. */
  current: number;
  /**
   * Signed drag along the face normal / radial direction. A hole face
   * drag moves the wall radially, so the diameter changes by twice
   * the drag; face and fillet values change by the drag itself.
   */
  drag?: number | undefined;
  /** Absolute target value; mutually exclusive with `drag`. */
  value?: number | undefined;
  /** Face target: which planar face the offsetFace patch applies to. */
  face?: 'top' | 'bottom' | undefined;
  /** Face target: distance to the opposite face; inward drags stop there. */
  thickness?: number | undefined;
  /** Fillet target: widths of the faces adjacent to the fillet. */
  adjacentWidths?: number[] | undefined;
  /** Hole target: smallest distance from hole centre to a body edge. */
  minEdgeDistance?: number | undefined;
  /** Hole target: counterbore/countersink diameter that must stay larger. */
  counterboreDiameter?: number | undefined;
  /** Hole target: fit derivation the diameter was derived from, if any. */
  fit?: 'none' | 'clearance' | 'tapped' | 'threaded' | undefined;
  /** Optional snap increment applied to the resolved value. */
  snap?: number | undefined;
}

export type PressPullPatch =
  | { kind: 'offsetFace'; face: 'top' | 'bottom'; distance: number }
  | { kind: 'fillet'; radius: number }
  | { kind: 'hole'; diameter: number };

export interface ResolvedPressPull {
  ok: boolean;
  target: PressPullTarget;
  current: number;
  /** Resolved absolute value (offset distance / radius / diameter). */
  value: number;
  /** value - current. */
  delta: number;
  /** Drag that produces this value (hole: half the diameter delta). */
  drag: number;
  /** Feature patch to apply, null when refused. */
  patch: PressPullPatch | null;
  limits: { min: number | null; max: number | null };
  refusals: string[];
  warnings: string[];
}

const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const round6 = (value: number): number => Math.round(value * 1e6) / 1e6;

export function pressPullCatalogue() {
  return {
    targets: PRESS_PULL_TARGETS,
    holeDragDoublesDiameter: true,
    patchKinds: ['offsetFace', 'fillet', 'hole'],
  };
}

export function resolvePressPull(input: PressPullInput): ResolvedPressPull {
  const refusals: string[] = [];
  const warnings: string[] = [];
  const target = PRESS_PULL_TARGETS.includes(input.target) ? input.target : 'face';
  if (!PRESS_PULL_TARGETS.includes(input.target)) {
    refusals.push(`unknown press-pull target: ${String(input.target)}`);
  }
  const current = finite(input.current) ? input.current : Number.NaN;
  if (!finite(current)) refusals.push('current value must be a finite number');
  if (input.drag !== undefined && input.value !== undefined) {
    refusals.push('give either a drag or an absolute value, not both');
  }
  if (input.drag === undefined && input.value === undefined) {
    refusals.push('give a drag or an absolute value');
  }
  if (input.drag !== undefined && !finite(input.drag)) {
    refusals.push('drag must be a finite number');
  }
  if (input.value !== undefined && !finite(input.value)) {
    refusals.push('value must be a finite number');
  }
  if (target !== 'face' && finite(current) && current <= 0) {
    refusals.push(`current ${target === 'fillet' ? 'radius' : 'diameter'} must be positive`);
  }

  const radialFactor = target === 'hole' ? 2 : 1;
  let value =
    input.value !== undefined && finite(input.value)
      ? input.value
      : finite(current) && finite(input.drag)
        ? current + radialFactor * input.drag
        : Number.NaN;

  if (finite(value) && input.snap !== undefined) {
    if (!finite(input.snap) || input.snap <= 0) {
      refusals.push('snap increment must be a positive number');
    } else {
      const snapped = round6(Math.round(value / input.snap) * input.snap);
      if (snapped !== round6(value)) warnings.push(`value snapped to ${snapped} mm`);
      value = snapped;
    }
  }
  value = finite(value) ? round6(value) : value;

  let min: number | null = null;
  let max: number | null = null;
  if (target === 'face') {
    if (input.face !== undefined && input.face !== 'top' && input.face !== 'bottom') {
      refusals.push(`unknown face: ${String(input.face)}`);
    }
    if (input.thickness !== undefined) {
      if (!finite(input.thickness) || input.thickness <= 0) {
        refusals.push('thickness must be a positive number');
      } else if (finite(current)) {
        // The face may not be pulled through the opposite face.
        min = round6(current - input.thickness);
        if (finite(value) && value <= min) {
          refusals.push(
            `offset ${value} mm reaches the opposite face (thickness ${input.thickness} mm)`,
          );
        }
      }
    }
  } else if (target === 'fillet') {
    min = 0;
    if (finite(value) && value <= 0) {
      refusals.push('fillet radius must stay positive; delete the fillet feature to remove it');
    }
    const widths = (input.adjacentWidths ?? []).filter((w) => finite(w) && w > 0);
    if ((input.adjacentWidths ?? []).length !== widths.length) {
      refusals.push('adjacent face widths must be positive numbers');
    }
    if (widths.length > 0) {
      // A 90-degree fillet's tangent length equals its radius, so the
      // radius cannot exceed the narrowest adjacent face.
      max = round6(Math.min(...widths));
      if (finite(value) && value > max) {
        refusals.push(`fillet radius ${value} mm exceeds the narrowest adjacent face (${max} mm)`);
      }
    }
  } else {
    min = 0;
    if (finite(value) && value <= 0) {
      refusals.push('hole diameter must stay positive; delete the hole feature to remove it');
    }
    if (input.minEdgeDistance !== undefined) {
      if (!finite(input.minEdgeDistance) || input.minEdgeDistance <= 0) {
        refusals.push('minimum edge distance must be a positive number');
      } else {
        max = round6(2 * input.minEdgeDistance);
        if (finite(value) && value >= max) {
          refusals.push(
            `hole diameter ${value} mm breaks through the nearest edge (max ${max} mm)`,
          );
        }
      }
    }
    if (input.counterboreDiameter !== undefined) {
      if (!finite(input.counterboreDiameter) || input.counterboreDiameter <= 0) {
        refusals.push('counterbore diameter must be a positive number');
      } else if (finite(value) && value >= input.counterboreDiameter) {
        refusals.push(
          `hole diameter ${value} mm must stay below the counterbore diameter (${input.counterboreDiameter} mm)`,
        );
      }
    }
    if (input.fit !== undefined && input.fit !== 'none' && finite(value) && value !== current) {
      warnings.push(
        `diameter was derived from the ${input.fit} fit; press-pull overrides the fit derivation`,
      );
    }
  }

  if (finite(value) && finite(current) && value === current && refusals.length === 0) {
    warnings.push('press-pull does not change the value');
  }

  const ok = refusals.length === 0 && finite(value) && finite(current);
  const delta = ok ? round6(value - current) : 0;
  const patch: PressPullPatch | null = !ok
    ? null
    : target === 'face'
      ? { kind: 'offsetFace', face: input.face ?? 'top', distance: delta }
      : target === 'fillet'
        ? { kind: 'fillet', radius: value }
        : { kind: 'hole', diameter: value };

  return {
    ok,
    target,
    current,
    value: finite(value) ? value : current,
    delta,
    drag: ok ? round6(delta / radialFactor) : 0,
    patch,
    limits: { min, max },
    refusals,
    warnings,
  };
}
