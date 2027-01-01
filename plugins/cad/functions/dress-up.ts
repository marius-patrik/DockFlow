/**
 * Fillet + chamfer dress-up depth engine (Fusion parity §4, slice 29;
 * contract .agents/requirements/cad-dress-up.md). Pure catalogue + resolution
 * shared by the panel, the cad.dressUp.* procedures (auto-MCP) and
 * tests; the OCCT kernel re-derives geometry from the same fields.
 * Units are mm. Junk-tolerant: never throws on persisted shapes.
 */

import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import type {
  CadChamferFeature,
  CadChamferMode,
  CadFaceSet,
  CadFilletFeature,
  CadFilletMode,
  CadFilletStation,
} from './cad-types';

export type { CadChamferMode, CadFaceSet, CadFilletMode, CadFilletStation };

export const FILLET_MODES: CadFilletMode[] = [
  'constant',
  'variable',
  'chord',
  'face',
  'full-round',
];
export const CHAMFER_MODES: CadChamferMode[] = ['equal', 'two-distance', 'distance-angle'];
export const FACE_SETS: CadFaceSet[] = ['top', 'bottom', 'side'];

export function dressUpCatalogue() {
  return {
    filletModes: FILLET_MODES,
    chamferModes: CHAMFER_MODES,
    faceSets: FACE_SETS,
    edgeSelectors: ['all', 'vertical', 'horizontal'] as const,
    continuity: ['tangent', 'curvature'] as const,
    maxStations: 16,
    maxCornerSetback: 0.45,
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const positive = (value: unknown, fallback: number): number => {
  const n = finite(value, fallback);
  return n > 0 ? n : fallback;
};

/** Sorted, deduped (last wins), clamped station law; junk dropped. */
export function normaliseStations(
  stations: CadFilletStation[] | undefined,
  warnings: string[],
): CadFilletStation[] {
  if (!Array.isArray(stations)) return [];
  const byAt = new Map<number, number>();
  for (const station of stations.slice(0, 64)) {
    const at = finite(station?.at, Number.NaN);
    const radius = finite(station?.radius, Number.NaN);
    if (!Number.isFinite(at) || !Number.isFinite(radius) || radius <= 0) {
      warnings.push('dropped junk fillet station');
      continue;
    }
    byAt.set(Math.min(1, Math.max(0, at)), radius);
  }
  return [...byAt.entries()]
    .sort((a, b) => a[0] - b[0])
    .slice(0, 16)
    .map(([at, radius]) => ({ at, radius }));
}

/** Interpolated radius of a station law at `at` (0..1). */
export function radiusAtStation(law: CadFilletStation[], at: number): number {
  if (law.length === 0) return 0;
  const t = Math.min(1, Math.max(0, finite(at, 0)));
  if (t <= (law[0]?.at ?? 0)) return law[0]?.radius ?? 0;
  const last = law[law.length - 1]!;
  if (t >= last.at) return last.radius;
  for (let i = 1; i < law.length; i++) {
    if (t <= (law[i]?.at ?? 0)) {
      const span = (law[i]?.at ?? 0) - (law[i - 1]?.at ?? 0);
      const f = span > 0 ? (t - (law[i - 1]?.at ?? 0)) / span : 0;
      return (law[i - 1]?.radius ?? 0) + f * ((law[i]?.radius ?? 0) - (law[i - 1]?.radius ?? 0));
    }
  }
  return last.radius;
}

/** Chord between tangent points → radius for a dihedral angle. */
export function radiusFromChord(chordLength: number, dihedralDeg = 90): number {
  const chord = positive(chordLength, 0);
  const dihedral = Math.min(179, Math.max(1, finite(dihedralDeg, 90)));
  return chord / (2 * Math.cos((dihedral * Math.PI) / 360));
}

export interface ResolvedFillet {
  mode: CadFilletMode;
  /** Base radius after chord resolution. */
  radius: number;
  /** Station law the kernel applies (empty = constant radius). */
  law: CadFilletStation[];
  faceSet: CadFaceSet;
  tangentChain: boolean;
  continuity: 'tangent' | 'curvature';
  radiusAtStart: number;
  radiusAtMiddle: number;
  radiusAtEnd: number;
  warnings: string[];
}

export function resolveFillet(
  feature: PartialUndefined<CadFilletFeature> & { radius: number },
): ResolvedFillet {
  const warnings: string[] = [];
  const mode: CadFilletMode = FILLET_MODES.includes(feature.mode as CadFilletMode)
    ? (feature.mode as CadFilletMode)
    : 'constant';
  let radius = positive(feature.radius, 1);
  if (feature.radius !== undefined && !(finite(feature.radius, 0) > 0)) {
    warnings.push('fillet radius must be positive; using 1');
  }
  if (mode === 'chord') {
    const chord = positive(feature.chordLength, 0);
    if (chord > 0) radius = radiusFromChord(chord, feature.dihedralDeg);
    else warnings.push('chord mode without chordLength; using radius');
  }

  let law = normaliseStations(feature.stations, warnings);
  if (law.length === 1) {
    warnings.push('single station treated as constant radius');
    radius = law[0]?.radius ?? 0;
    law = [];
  }
  if (law.length === 0 && mode === 'variable') {
    const end = positive(feature.radiusEnd, radius);
    if (end !== radius) {
      law = [
        { at: 0, radius },
        { at: 1, radius: end },
      ];
    }
  }

  const setback = finite(feature.cornerSetback, 0);
  if (setback > 0) {
    const clamped = Math.min(0.45, setback);
    if (clamped !== setback) warnings.push('corner setback clamped to 0.45');
    const cornerRadius = positive(feature.setbackRadius, radius * 0.25);
    const base =
      law.length > 0
        ? law
        : [
            { at: 0, radius },
            { at: 1, radius },
          ];
    const merged = new Map<number, number>();
    for (const s of base) merged.set(s.at, s.radius);
    merged.set(0, cornerRadius);
    merged.set(clamped, radiusAtStation(base, clamped));
    merged.set(1 - clamped, radiusAtStation(base, 1 - clamped));
    merged.set(1, cornerRadius);
    law = [...merged.entries()].sort((a, b) => a[0] - b[0]).map(([at, r]) => ({ at, radius: r }));
  }

  const faceSet: CadFaceSet = FACE_SETS.includes(feature.faceSet as CadFaceSet)
    ? (feature.faceSet as CadFaceSet)
    : 'top';
  if ((mode === 'face' || mode === 'full-round') && !feature.faceSet) {
    warnings.push(`${mode} fillet without faceSet; using top`);
  }
  const at = (t: number) => (law.length > 0 ? radiusAtStation(law, t) : radius);
  return {
    mode,
    radius,
    law,
    faceSet,
    tangentChain: feature.tangentChain === true,
    continuity: feature.continuity === 'curvature' ? 'curvature' : 'tangent',
    radiusAtStart: at(0),
    radiusAtMiddle: at(0.5),
    radiusAtEnd: at(1),
    warnings,
  };
}

export interface ResolvedChamfer {
  mode: CadChamferMode;
  distance: number;
  distance2: number;
  /** Effective chamfer angle in degrees, atan(d2/d). */
  angleDeg: number;
  flip: boolean;
  tangentChain: boolean;
  warnings: string[];
}

export function resolveChamfer(
  feature: PartialUndefined<CadChamferFeature> & { distance: number },
): ResolvedChamfer {
  const warnings: string[] = [];
  const mode: CadChamferMode = CHAMFER_MODES.includes(feature.mode as CadChamferMode)
    ? (feature.mode as CadChamferMode)
    : feature.distance2 !== undefined
      ? 'two-distance'
      : 'equal';
  let distance = positive(feature.distance, 1);
  if (!(finite(feature.distance, 0) > 0)) {
    warnings.push('chamfer distance must be positive; using 1');
  }
  let distance2 = distance;
  if (mode === 'two-distance') {
    distance2 = positive(feature.distance2, distance);
    if (feature.distance2 === undefined) {
      warnings.push('two-distance chamfer without distance2; using equal');
    }
  } else if (mode === 'distance-angle') {
    const angle = finite(feature.angleDeg, 45);
    const clamped = Math.min(89, Math.max(1, angle));
    if (clamped !== angle) warnings.push('chamfer angle clamped to 1..89');
    distance2 = distance * Math.tan((clamped * Math.PI) / 180);
  }
  const flip = feature.flip === true;
  if (flip) [distance, distance2] = [distance2, distance];
  return {
    mode,
    distance,
    distance2,
    angleDeg: (Math.atan2(distance2, distance) * 180) / Math.PI,
    flip,
    tangentChain: feature.tangentChain === true,
    warnings,
  };
}
