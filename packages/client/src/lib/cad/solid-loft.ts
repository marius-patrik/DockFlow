/**
 * Solid loft guide-rail / centreline / end-condition engine (Fusion
 * parity §4: "Loft: multiple profiles, guide rails, centreline" and
 * "Loft: tangent/smooth condition at start/end profiles"). Pure
 * catalogue + station resolution shared by the panel, the
 * cad.loft.* procedures (auto-MCP) and tests; the OCCT kernel
 * (packages/server/src/cad/kernel.py `loft_stations`) re-derives the
 * same station list and lofts the profile wires through it. Units
 * are mm. Junk-tolerant: never throws, warnings name the junk.
 *
 * Semantics (sections are sketch profiles at heights along Z):
 * - centreline: a 3D polyline; each section's profile origin rides
 *   the centreline point interpolated at the section height, so the
 *   loft spine follows the centreline instead of the Z axis.
 * - guide rails: 3D polylines beside the loft. At any height a
 *   rail's distance from the centreline, relative to its distance
 *   at the first section, scales the profile — a rail point that
 *   starts on a centred profile's boundary stays on the lofted
 *   surface. Several rails average; their spread is reported.
 *   Rail/centreline vertices between two sections of the same
 *   sketch become intermediate stations, so the rail shapes the
 *   surface between sections, not only at them.
 * - end conditions: `tangent` pins the surface derivative at the
 *   end profile to the section-progression derivative (times
 *   `magnitude`), `smooth` pins it to the quadratic through the
 *   first/last three sections (curvature-matched; with two
 *   sections it resolves as tangent). Both are realised as ghost
 *   stations just inside the end profile, so the solid still ends
 *   exactly at the end sections. `free` (default) adds none.
 * Closed (wrap-around) loft stays open: sections are horizontal
 * profiles, so a wrap would need oriented section planes.
 */

import type { CadLoftEndCondition, CadLoftFeature } from '../cad-types';
import type { PartialUndefined } from '../omit-undefined';

export type { CadLoftEndCondition };
export type Vec3 = [number, number, number];

export const LOFT_END_CONDITIONS: CadLoftEndCondition[] = ['free', 'tangent', 'smooth'];
export const MAX_LOFT_GUIDE_RAILS = 16;
export const MAX_LOFT_MAGNITUDE = 10;
/** Ghost station spacing as a fraction of the end section spacing. */
export const LOFT_GHOST_FRACTION = 0.1;

export function solidLoftCatalogue() {
  return {
    endConditions: LOFT_END_CONDITIONS,
    maxGuideRails: MAX_LOFT_GUIDE_RAILS,
    maxMagnitude: MAX_LOFT_MAGNITUDE,
    ghostFraction: LOFT_GHOST_FRACTION,
    defaults: { startCondition: 'free', endCondition: 'free', magnitude: 1, ruled: false },
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const vec = (value: unknown): Vec3 | null =>
  Array.isArray(value) && value.length === 3
    ? [finite(value[0], 0), finite(value[1], 0), finite(value[2], 0)]
    : null;

const polyline = (value: unknown): Vec3[] =>
  Array.isArray(value)
    ? value.flatMap((point) => {
        const p = vec(point);
        return p ? [p] : [];
      })
    : [];

/** Polyline point interpolated at height z (clamped to the ends). */
function pointAtZ(points: Vec3[], z: number): Vec3 {
  const first = points[0] as Vec3;
  const last = points[points.length - 1] as Vec3;
  if (points.length === 1) return first;
  const ascending = last[2] >= first[2];
  if (ascending ? z <= first[2] : z >= first[2]) return first;
  if (ascending ? z >= last[2] : z <= last[2]) return last;
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i] as Vec3;
    const b = points[i + 1] as Vec3;
    if ((z - a[2]) * (z - b[2]) <= 0 && a[2] !== b[2]) {
      const t = (z - a[2]) / (b[2] - a[2]);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z];
    }
  }
  return last;
}

export interface LoftStation {
  sketchId: string;
  z: number;
  /** Profile scale about its origin (section scale × rail factor). */
  scale: number;
  /** Profile origin offset in XY (centreline point at z). */
  offset: [number, number];
  source: 'section' | 'guide' | 'start-ghost' | 'end-ghost';
}

export interface ResolvedLoft {
  stations: LoftStation[];
  /** Per-section rail scale factor actually applied. */
  railFactors: number[];
  /** Largest disagreement between rails at any section (0 = agree). */
  railSpread: number;
  warnings: string[];
}

export type LoftInput = PartialUndefined<
  Pick<
    CadLoftFeature,
    | 'sections'
    | 'guideRails'
    | 'centreline'
    | 'startCondition'
    | 'endCondition'
    | 'startMagnitude'
    | 'endMagnitude'
    | 'ruled'
  >
>;

interface Section {
  sketchId: string;
  z: number;
  scale: number;
}

function normalizeLoftInput(input: LoftInput) {
  const warnings: string[] = [];
  const sections: Section[] = (Array.isArray(input.sections) ? input.sections : []).map(
    (section) => {
      let scale = finite(section?.scale, 1);
      if (scale <= 0) {
        warnings.push(`loft section scale must be positive; using 1 (sketch ${section?.sketchId})`);
        scale = 1;
      }
      return { sketchId: String(section?.sketchId ?? ''), z: finite(section?.z, 0), scale };
    },
  );
  if (sections.length < 2) warnings.push('loft needs at least two sections');
  for (let i = 0; i + 1 < sections.length; i += 1) {
    if ((sections[i] as Section).z === (sections[i + 1] as Section).z) {
      warnings.push('loft sections share a height; station order kept as given');
    }
  }
  const condition = (value: unknown, label: string): CadLoftEndCondition => {
    if (value === undefined) return 'free';
    if (LOFT_END_CONDITIONS.includes(value as CadLoftEndCondition)) {
      return value as CadLoftEndCondition;
    }
    warnings.push(`unknown loft ${label} condition: ${String(value)}`);
    return 'free';
  };
  const magnitude = (value: unknown, label: string): number => {
    const m = finite(value, 1);
    if (m <= 0 || m > MAX_LOFT_MAGNITUDE) {
      warnings.push(`loft ${label} magnitude must be within (0, ${MAX_LOFT_MAGNITUDE}]; using 1`);
      return 1;
    }
    return m;
  };
  const rails = (Array.isArray(input.guideRails) ? input.guideRails : [])
    .slice(0, MAX_LOFT_GUIDE_RAILS)
    .map((rail) => polyline(rail?.points))
    .filter((points) => points.length >= 2);
  if (Array.isArray(input.guideRails) && rails.length < input.guideRails.length) {
    warnings.push('loft guide rail needs at least two points; dropped');
  }
  const centreline = polyline(input.centreline);
  if (input.centreline !== undefined && centreline.length < 2) {
    warnings.push('loft centreline needs at least two points; ignored');
  }
  return {
    sections,
    rails,
    centreline: centreline.length >= 2 ? centreline : [],
    startCondition: condition(input.startCondition, 'start'),
    endCondition: condition(input.endCondition, 'end'),
    startMagnitude: magnitude(input.startMagnitude, 'start'),
    endMagnitude: magnitude(input.endMagnitude, 'end'),
    warnings,
  };
}

export function resolveLoft(input: LoftInput): ResolvedLoft {
  const {
    sections,
    rails,
    centreline,
    startCondition,
    endCondition,
    startMagnitude,
    endMagnitude,
    warnings,
  } = normalizeLoftInput(input);
  if (sections.length < 2) return { stations: [], railFactors: [], railSpread: 0, warnings };

  const centreAt = (z: number): [number, number] => {
    if (centreline.length === 0) return [0, 0];
    const p = pointAtZ(centreline, z);
    return [p[0], p[1]];
  };
  const zFirst = (sections[0] as Section).z;
  const railBase = rails.map((rail) => {
    const p = pointAtZ(rail, zFirst);
    const c = centreAt(zFirst);
    return Math.hypot(p[0] - c[0], p[1] - c[1]);
  });
  rails.forEach((_, i) => {
    if ((railBase[i] as number) < 1e-9) {
      warnings.push('loft guide rail starts on the centreline; it cannot scale the profile');
    }
  });
  let railSpread = 0;
  const railFactorAt = (z: number): number => {
    const factors: number[] = [];
    rails.forEach((rail, i) => {
      const base = railBase[i] as number;
      if (base < 1e-9) return;
      const p = pointAtZ(rail, z);
      const c = centreAt(z);
      factors.push(Math.hypot(p[0] - c[0], p[1] - c[1]) / base);
    });
    if (factors.length === 0) return 1;
    railSpread = Math.max(railSpread, Math.max(...factors) - Math.min(...factors));
    return factors.reduce((sum, f) => sum + f, 0) / factors.length;
  };
  const baseScaleAt = (z: number): number => {
    for (let i = 0; i + 1 < sections.length; i += 1) {
      const a = sections[i] as Section;
      const b = sections[i + 1] as Section;
      if ((z - a.z) * (z - b.z) <= 0 && a.z !== b.z) {
        return a.scale + ((b.scale - a.scale) * (z - a.z)) / (b.z - a.z);
      }
    }
    return (z < zFirst ? sections[0] : sections[sections.length - 1])?.scale ?? 1;
  };
  const stationAt = (
    sketchId: string,
    z: number,
    source: LoftStation['source'],
  ): LoftStation => ({
    sketchId,
    z,
    scale: baseScaleAt(z) * railFactorAt(z),
    offset: centreAt(z),
    source,
  });

  const resolved: LoftStation[] = sections.map((section) =>
    stationAt(section.sketchId, section.z, 'section'),
  );
  const railFactors = sections.map((section) => railFactorAt(section.z));

  // Ghost stations pinning an end derivative (see header). Values are
  // extrapolated from the resolved end sections, magnitude-scaled.
  const ghosts = (
    condition: CadLoftEndCondition,
    magnitude: number,
    end: LoftStation[],
    source: 'start-ghost' | 'end-ghost',
  ): LoftStation[] => {
    if (condition === 'free' || end.length < 2) return [];
    const [a, b] = end as [LoftStation, LoftStation];
    const dz = b.z - a.z;
    if (dz === 0) return [];
    const value = (pick: (s: LoftStation) => number, z: number): number => {
      if (condition === 'smooth' && end.length >= 3) {
        const c = end[2] as LoftStation;
        const lagrange = (s: LoftStation, o1: LoftStation, o2: LoftStation) =>
          ((z - o1.z) * (z - o2.z)) / ((s.z - o1.z) * (s.z - o2.z) || 1);
        const quad =
          pick(a) * lagrange(a, b, c) + pick(b) * lagrange(b, a, c) + pick(c) * lagrange(c, a, b);
        return pick(a) + magnitude * (quad - pick(a));
      }
      return pick(a) + (magnitude * (pick(b) - pick(a)) * (z - a.z)) / dz;
    };
    const count = condition === 'smooth' && end.length >= 3 ? 2 : 1;
    const out: LoftStation[] = [];
    for (let k = 1; k <= count; k += 1) {
      const z = a.z + dz * LOFT_GHOST_FRACTION * k;
      const scale = value((s) => s.scale, z);
      if (scale <= 0) warnings.push('loft end condition extrapolates to a non-positive scale');
      out.push({
        sketchId: a.sketchId,
        z,
        scale: Math.max(scale, 1e-6),
        offset: [value((s) => s.offset[0], z), value((s) => s.offset[1], z)],
        source,
      });
    }
    if (condition === 'smooth' && end.length < 3) {
      warnings.push('loft smooth end condition needs three sections; resolved as tangent');
    }
    return source === 'start-ghost' ? out : out.reverse();
  };

  const stations: LoftStation[] = [];
  const startGhosts = ghosts(startCondition, startMagnitude, resolved.slice(0, 3), 'start-ghost');
  const endGhosts = ghosts(endCondition, endMagnitude, resolved.slice(-3).reverse(), 'end-ghost');
  if (resolved[0]) stations.push(resolved[0], ...startGhosts);
  for (let i = 0; i + 1 < sections.length; i += 1) {
    const a = sections[i] as Section;
    const b = sections[i + 1] as Section;
    if (a.sketchId === b.sketchId && a.z !== b.z) {
      const lo = Math.min(a.z, b.z);
      const hi = Math.max(a.z, b.z);
      const vertexZ = [
        ...rails.flatMap((rail) => rail.map((p) => p[2])),
        ...centreline.map((p) => p[2]),
      ]
        .filter((z) => z > lo && z < hi)
        .sort((x, y) => (a.z < b.z ? x - y : y - x));
      for (const z of [...new Set(vertexZ)]) {
        stations.push(stationAt(a.sketchId, z, 'guide'));
      }
    }
    const next = resolved[i + 1] as LoftStation;
    if (i + 2 === sections.length) stations.push(...endGhosts);
    stations.push(next);
  }
  return { stations, railFactors, railSpread, warnings };
}
