/**
 * Surface creation + boundary editing engine (Fusion parity §5,
 * slice 32; contract .agents/requirements/cad-surfaces.md). Pure catalogue +
 * resolution shared by the panel, the cad.surface.* procedures
 * (auto-MCP) and tests; the OCCT kernel re-derives geometry from
 * the same fields. Units are mm. Junk-tolerant: never throws.
 */

import type {
  CadExtendEdge,
  CadExtendSurfaceFeature,
  CadExtendType,
  CadPatchEdgeCondition,
  CadPatchFeature,
  CadRuledDirectionType,
  CadRuledSurfaceFeature,
  CadSweepSurfaceFeature,
  CadTrimKeepSide,
  CadTrimSurfaceFeature,
  CadTrimTool,
} from '@dockflow/plugin-cad/functions/cad-types';

export type {
  CadExtendEdge,
  CadExtendType,
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadTrimKeepSide,
  CadTrimTool,
};

export type Vec3 = [number, number, number];

export const SURFACE_KINDS = [
  'sweepSurface',
  'patch',
  'ruledSurface',
  'trimSurface',
  'untrimSurface',
  'extendSurface',
] as const;
export const SWEEP_ORIENTATIONS = ['tangent', 'fixed'] as const;
export const EDGE_CONDITIONS: CadPatchEdgeCondition[] = ['g0', 'g1', 'g2'];
export const RULED_DIRECTION_TYPES: CadRuledDirectionType[] = ['normal', 'tangent', 'sweep'];
export const TRIM_TOOLS: CadTrimTool[] = ['curve', 'sketch', 'face', 'plane'];
export const TRIM_KEEP_SIDES: CadTrimKeepSide[] = ['inside', 'outside', 'both'];
export const EXTEND_TYPES: CadExtendType[] = ['natural', 'linear'];
export const EXTEND_EDGES: CadExtendEdge[] = ['north', 'south', 'east', 'west'];
export const TRIM_FACES = ['top', 'bottom', 'front', 'back', 'left', 'right'] as const;

export function surfaceCatalogue() {
  return {
    kinds: SURFACE_KINDS,
    orientations: SWEEP_ORIENTATIONS,
    edgeConditions: EDGE_CONDITIONS,
    ruledDirectionTypes: RULED_DIRECTION_TYPES,
    trimTools: TRIM_TOOLS,
    trimKeepSides: TRIM_KEEP_SIDES,
    trimFaces: TRIM_FACES,
    extendTypes: EXTEND_TYPES,
    extendEdges: EXTEND_EDGES,
    maxPolylinePoints: 1000,
    maxRails: 2,
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const isVec = (value: unknown): value is Vec3 =>
  Array.isArray(value) &&
  value.length === 3 &&
  value.every((v) => typeof v === 'number' && Number.isFinite(v));

/** Clean a polyline: finite Vec3 points only, consecutive dupes dropped. */
export function cleanPolyline(value: unknown): Vec3[] {
  if (!Array.isArray(value)) return [];
  const points: Vec3[] = [];
  for (const entry of value.slice(0, 1000)) {
    if (!isVec(entry)) continue;
    const point: Vec3 = [entry[0], entry[1], entry[2]];
    const last = points[points.length - 1];
    if (!last || length(sub(point, last)) > 1e-12) points.push(point);
  }
  return points;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (v: Vec3, s: number): Vec3 => [v[0] * s, v[1] * s, v[2] * s];
const length = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: Vec3, fallback: Vec3): Vec3 => {
  const len = length(v);
  return len > 1e-12 ? scale(v, 1 / len) : fallback;
};

export function polylineLength(points: Vec3[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += length(sub(points[i] as Vec3, points[i - 1] as Vec3));
  }
  return total;
}

/** Point at normalised arc-length parameter t (0..1, clamped). */
export function samplePolyline(points: Vec3[], t: number): Vec3 {
  const clean = cleanPolyline(points);
  if (clean.length === 0) return [0, 0, 0];
  if (clean.length === 1) return clean[0] as Vec3;
  const total = polylineLength(clean);
  let remaining = Math.min(1, Math.max(0, finite(t, 0))) * total;
  for (let i = 1; i < clean.length; i++) {
    const from = clean[i - 1] as Vec3;
    const to = clean[i] as Vec3;
    const seg = length(sub(to, from));
    if (remaining <= seg || i === clean.length - 1) {
      return add(from, scale(sub(to, from), seg > 0 ? Math.min(1, remaining / seg) : 0));
    }
    remaining -= seg;
  }
  return clean[clean.length - 1] as Vec3;
}

/** `count` arc-length-even points along the polyline (endpoints kept). */
export function resamplePolyline(points: Vec3[], count: number): Vec3[] {
  const n = Math.min(1000, Math.max(2, Math.round(finite(count, 2))));
  return Array.from({ length: n }, (_, i) => samplePolyline(points, i / (n - 1)));
}

export interface ResolvedSweepSurface {
  profile: Vec3[];
  path: Vec3[];
  rails: Vec3[][];
  orientation: (typeof SWEEP_ORIENTATIONS)[number];
  sections: Vec3[][];
  warnings: string[];
}

/**
 * Section polylines the kernel lofts: profile offsets from its first
 * point, placed at each path point; rails pin the profile end
 * (rail 0) / start (rail 1) by linear blend along the profile.
 */
export function sweepSections(profile: Vec3[], path: Vec3[], rails: Vec3[][]): Vec3[][] {
  if (profile.length < 2 || path.length < 2) return [];
  const origin = profile[0] as Vec3;
  const offsets = profile.map((p) => sub(p, origin));
  const endOffset = offsets[offsets.length - 1] as Vec3;
  const endLen2 = dot(endOffset, endOffset);
  return path.map((station, index) => {
    const t = path.length > 1 ? index / (path.length - 1) : 0;
    const railEnd = rails[0] ? samplePolyline(rails[0], t) : null;
    const railStart = rails[1] ? samplePolyline(rails[1], t) : null;
    return offsets.map((offset) => {
      const s = endLen2 > 1e-12 ? dot(offset, endOffset) / endLen2 : 0;
      let point = add(station, offset);
      if (railEnd) {
        const target = add(station, endOffset);
        point = add(point, scale(sub(railEnd, target), Math.min(1, Math.max(0, s))));
      }
      if (railStart) {
        point = add(point, scale(sub(railStart, station), 1 - Math.min(1, Math.max(0, s))));
      }
      return point;
    });
  });
}

export function resolveSweepSurface(
  feature: Partial<CadSweepSurfaceFeature>,
): ResolvedSweepSurface {
  const warnings: string[] = [];
  const profile = cleanPolyline(feature.profile);
  const path = cleanPolyline(feature.path);
  if (profile.length < 2 && !feature.sketchId) {
    warnings.push('sweep surface needs a profile polyline or sketch');
  }
  if (path.length < 2) warnings.push('sweep surface path needs at least two points');
  const rails: Vec3[][] = [];
  for (const rail of (Array.isArray(feature.rails) ? feature.rails : []).slice(0, 2)) {
    const clean = cleanPolyline(rail);
    if (clean.length < 2) warnings.push('rail with fewer than two points dropped');
    else rails.push(clean);
  }
  if (Array.isArray(feature.rails) && feature.rails.length > 2) {
    warnings.push('only the first two rails pin the profile');
  }
  return {
    profile,
    path,
    rails,
    orientation: feature.orientation === 'fixed' ? 'fixed' : 'tangent',
    sections: sweepSections(profile, path, rails),
    warnings,
  };
}

/** Interior-ring blend toward the centre per edge condition. */
export function patchRingBlend(condition: CadPatchEdgeCondition): number {
  return condition === 'g2' ? 0.125 : condition === 'g1' ? 0.25 : 0.5;
}

export interface ResolvedPatch {
  boundary: Vec3[];
  edgeConditions: CadPatchEdgeCondition[];
  guides: Vec3[][];
  guidePoints: Vec3[];
  centre: Vec3;
  /** Signed boundary loop area projected on its dominant plane. */
  loopArea: number;
  warnings: string[];
}

export function resolvePatch(feature: Partial<CadPatchFeature>): ResolvedPatch {
  const warnings: string[] = [];
  let boundary = cleanPolyline(feature.boundary);
  // Drop a repeated closing point; the loop closes implicitly.
  if (
    boundary.length > 1 &&
    length(sub(boundary[0] as Vec3, boundary[boundary.length - 1] as Vec3)) <= 1e-12
  ) {
    boundary = boundary.slice(0, -1);
  }
  if (boundary.length > 0 && boundary.length < 3) {
    warnings.push('patch boundary needs at least three points');
  }
  const segments = boundary.length;
  const rawConditions = Array.isArray(feature.edgeConditions) ? feature.edgeConditions : [];
  if (segments > 0 && rawConditions.length > 0 && rawConditions.length !== segments) {
    warnings.push(
      `edge conditions ${rawConditions.length} for ${segments} segments; padded with g0`,
    );
  }
  const edgeConditions: CadPatchEdgeCondition[] = Array.from({ length: segments }, (_, i) =>
    EDGE_CONDITIONS.includes(rawConditions[i] as CadPatchEdgeCondition)
      ? (rawConditions[i] as CadPatchEdgeCondition)
      : 'g0',
  );
  const guides: Vec3[][] = [];
  for (const guide of (Array.isArray(feature.guides) ? feature.guides : []).slice(0, 16)) {
    const clean = cleanPolyline(guide);
    if (clean.length < 2) warnings.push('guide curve with fewer than two points dropped');
    else guides.push(clean);
  }
  const guidePoints = cleanPolyline(feature.guidePoints).slice(0, 64);
  const centre: Vec3 =
    boundary.length > 0
      ? scale(
          boundary.reduce<Vec3>((sum, p) => add(sum, p), [0, 0, 0]),
          1 / boundary.length,
        )
      : [0, 0, 0];
  if (boundary.length >= 3) {
    const mins: Vec3 = [0, 1, 2].map((axis) =>
      Math.min(...boundary.map((p) => p[axis] as number)),
    ) as Vec3;
    const maxs: Vec3 = [0, 1, 2].map((axis) =>
      Math.max(...boundary.map((p) => p[axis] as number)),
    ) as Vec3;
    for (const point of guidePoints) {
      const outside = [0, 1, 2].some(
        (axis) =>
          (point[axis] as number) < (mins[axis] as number) - 1e-9 ||
          (point[axis] as number) > (maxs[axis] as number) + 1e-9,
      );
      if (outside) warnings.push('guide point outside the boundary bounding box');
    }
  }
  // Newell area magnitude / 2.
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < boundary.length; i++) {
    const a = boundary[i] as Vec3;
    const b = boundary[(i + 1) % boundary.length] as Vec3;
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return {
    boundary,
    edgeConditions,
    guides,
    guidePoints,
    centre,
    loopArea: Math.hypot(nx, ny, nz) / 2,
    warnings,
  };
}

export interface ResolvedRuled {
  directionType: CadRuledDirectionType;
  /** Correspondence pairs [on edgeA, on edgeB] the rulings join. */
  rulings: Array<[Vec3, Vec3]>;
  edgeA: Vec3[];
  edgeB: Vec3[];
  warnings: string[];
}

export function resolveRuled(feature: Partial<CadRuledSurfaceFeature>): ResolvedRuled {
  const warnings: string[] = [];
  const edgeA = cleanPolyline(feature.edgeA);
  let edgeB = cleanPolyline(feature.edgeB);
  if (edgeA.length < 2) warnings.push('ruled surface edge A needs at least two points');
  if (edgeB.length < 2) warnings.push('ruled surface edge B needs at least two points');
  const directionType = RULED_DIRECTION_TYPES.includes(
    feature.directionType as CadRuledDirectionType,
  )
    ? (feature.directionType as CadRuledDirectionType)
    : 'normal';
  const count = Math.max(edgeA.length, edgeB.length, 2);
  const a = resamplePolyline(edgeA, count);
  let b = resamplePolyline(edgeB, count);
  if (directionType === 'tangent') {
    const shift = Math.min(0.9, Math.max(0, finite(feature.tangentShift, 0.25)));
    if (shift !== finite(feature.tangentShift, 0.25)) {
      warnings.push('tangent shift clamped to 0..0.9');
    }
    b = a.map((_, i) => samplePolyline(edgeB, Math.min(1, i / (count - 1) + shift)));
  } else if (directionType === 'sweep') {
    const direction = unit(isVec(feature.direction) ? feature.direction : [0, 0, 1], [0, 0, 1]);
    const distance = finite(feature.distance, 10);
    if (distance === 0) warnings.push('sweep distance is zero; edge B unchanged');
    edgeB = edgeB.map((p) => add(p, scale(direction, distance)));
    b = resamplePolyline(edgeB, count);
  }
  return {
    directionType,
    rulings: a.map((point, i) => [point, b[i] as Vec3]),
    edgeA: a,
    edgeB: b,
    warnings,
  };
}

export interface ResolvedTrim {
  tool: CadTrimTool;
  keepSide: CadTrimKeepSide;
  curve: Vec3[];
  face: (typeof TRIM_FACES)[number] | null;
  planePoint: Vec3;
  planeNormal: Vec3;
  warnings: string[];
}

export function resolveTrim(feature: Partial<CadTrimSurfaceFeature>): ResolvedTrim {
  const warnings: string[] = [];
  const tool = TRIM_TOOLS.includes(feature.tool as CadTrimTool)
    ? (feature.tool as CadTrimTool)
    : 'plane';
  const keepSide = TRIM_KEEP_SIDES.includes(feature.keepSide as CadTrimKeepSide)
    ? (feature.keepSide as CadTrimKeepSide)
    : 'inside';
  const curve = cleanPolyline(feature.curve);
  if (tool === 'curve' && curve.length < 3) {
    warnings.push('curve trim needs a closed loop of at least three points');
  }
  if (tool === 'sketch' && !feature.sketchId) warnings.push('sketch trim needs a sketch');
  const face =
    tool === 'face' && TRIM_FACES.includes(feature.face as (typeof TRIM_FACES)[number])
      ? (feature.face as (typeof TRIM_FACES)[number])
      : null;
  if (tool === 'face' && !face) warnings.push('face trim needs a named face; using right');
  const rawNormal: Vec3 = isVec(feature.planeNormal) ? feature.planeNormal : [1, 0, 0];
  if (tool === 'plane' && length(rawNormal) <= 1e-12) {
    warnings.push('trim plane normal is zero; using +X');
  }
  return {
    tool,
    keepSide,
    curve,
    face: tool === 'face' ? (face ?? 'right') : null,
    planePoint: isVec(feature.planePoint) ? feature.planePoint : ([0, 0, 0] as Vec3),
    planeNormal: unit(rawNormal, [1, 0, 0]),
    warnings,
  };
}

const EXTEND_DIRECTIONS: Record<CadExtendEdge, Vec3> = {
  east: [1, 0, 0],
  west: [-1, 0, 0],
  north: [0, 1, 0],
  south: [0, -1, 0],
};

export interface ResolvedExtend {
  edge: CadExtendEdge;
  edgePoints: Vec3[];
  extensionType: CadExtendType;
  direction: Vec3;
  /** Effective extension distance (toPoint resolved when present). */
  distance: number;
  warnings: string[];
}

export function resolveExtend(
  feature: Partial<CadExtendSurfaceFeature>,
  sheetCentre?: Vec3,
): ResolvedExtend {
  const warnings: string[] = [];
  const edge = EXTEND_EDGES.includes(feature.edge as CadExtendEdge)
    ? (feature.edge as CadExtendEdge)
    : 'east';
  const edgePoints = cleanPolyline(feature.edgePoints);
  if (feature.edgePoints !== undefined && edgePoints.length < 2) {
    warnings.push('extend edge polyline needs at least two points; using bbox edge');
  }
  const extensionType = EXTEND_TYPES.includes(feature.extensionType as CadExtendType)
    ? (feature.extensionType as CadExtendType)
    : 'natural';
  const direction = unit(
    isVec(feature.direction) ? feature.direction : EXTEND_DIRECTIONS[edge],
    EXTEND_DIRECTIONS[edge],
  );
  let distance = finite(feature.distance, 10);
  if (isVec(feature.toPoint)) {
    const anchor =
      edgePoints.length > 0
        ? scale(
            edgePoints.reduce<Vec3>((sum, p) => add(sum, p), [0, 0, 0]),
            1 / edgePoints.length,
          )
        : (sheetCentre ?? [0, 0, 0]);
    distance = dot(sub(feature.toPoint, anchor), direction);
    if (distance <= 0) warnings.push('to-object point is behind the edge; distance clamped');
  }
  if (distance <= 0) {
    warnings.push('extend distance must be positive; using 10');
    distance = 10;
  }
  return { edge, edgePoints, extensionType, direction, distance, warnings };
}
