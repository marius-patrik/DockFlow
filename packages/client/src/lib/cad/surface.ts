/**
 * Surface modelling depth engine (Fusion parity §5, slice 32;
 * contract .agents/requirements/cad-surface-depth.md). Pure catalogue,
 * feature resolution and analysis shared by the panel, the
 * cad.surface.* procedures (auto-MCP) and tests; the OCCT kernel
 * re-derives geometry from the same fields. Units mm/degrees.
 * Junk-tolerant: resolvers warn, never throw.
 */

import type {
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadSurfaceExtensionType,
  CadSurfaceKeep,
} from '@dockflow/plugin-cad/functions/cad-types';

export type {
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadSurfaceExtensionType,
  CadSurfaceKeep,
};
export type Vec3 = [number, number, number];

export const SURFACE_OPERATIONS = [
  'surfaceExtrude',
  'surfaceRevolve',
  'surfaceLoft',
  'surfaceSweep',
  'patch',
  'ruledSurface',
  'offsetSurface',
  'trimSurface',
  'extendSurface',
  'surfaceFillet',
  'surfaceChamfer',
  'splitSurface',
  'stitch',
  'unstitch',
  'reverseNormal',
  'thicken',
] as const;
export const PATCH_EDGE_CONDITIONS: CadPatchEdgeCondition[] = ['free', 'tangent', 'curvature'];
export const RULED_DIRECTION_TYPES: CadRuledDirectionType[] = ['normal', 'tangent', 'sweep'];
export const SURFACE_KEEPS: CadSurfaceKeep[] = ['positive', 'negative', 'both'];
export const SURFACE_EXTENSION_TYPES: CadSurfaceExtensionType[] = ['natural', 'linear'];
export const SURFACE_PLANES = ['XY', 'XZ', 'YZ'] as const;

export function surfaceCatalogue() {
  return {
    operations: [...SURFACE_OPERATIONS],
    patchEdgeConditions: PATCH_EDGE_CONDITIONS,
    ruledDirectionTypes: RULED_DIRECTION_TYPES,
    keeps: SURFACE_KEEPS,
    extensionTypes: SURFACE_EXTENSION_TYPES,
    planes: [...SURFACE_PLANES],
  };
}

const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const vec = (value: unknown): Vec3 | null =>
  Array.isArray(value) && value.length === 3 && value.every((v) => Number.isFinite(v))
    ? [value[0] as number, value[1] as number, value[2] as number]
    : null;

const points = (value: unknown): Vec3[] =>
  Array.isArray(value)
    ? value
        .map(vec)
        .filter((p): p is Vec3 => p !== null)
        .slice(0, 512)
    : [];

const pathLength = (path: Vec3[]): number =>
  path.reduce((sum, p, i) => {
    if (i === 0) return sum;
    const q = path[i - 1] as Vec3;
    return sum + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  }, 0);

export interface ResolvedSurface {
  kind: string;
  warnings: string[];
  [key: string]: unknown;
}

/** Validate/normalise any §5 surface feature for panel + kernel. */
export function resolveSurface(feature: Record<string, unknown>): ResolvedSurface {
  const warnings: string[] = [];
  const kind = typeof feature.kind === 'string' ? feature.kind : '';
  if (!(SURFACE_OPERATIONS as readonly string[]).includes(kind)) {
    warnings.push(`unknown surface operation: ${kind || '(none)'}`);
  }
  const out: ResolvedSurface = { kind, warnings };
  if (kind === 'surfaceSweep') {
    const path = points(feature.path);
    if (path.length < 2) warnings.push('surface sweep needs a path of at least two points');
    const railScale = finite(feature.railScale, 1);
    if (railScale <= 0) warnings.push('guide rail scale must be positive');
    out.path = path;
    out.pathLength = pathLength(path);
    out.railScale = railScale;
  }
  if (kind === 'patch') {
    const edgeCondition = PATCH_EDGE_CONDITIONS.includes(
      feature.edgeCondition as CadPatchEdgeCondition,
    )
      ? (feature.edgeCondition as CadPatchEdgeCondition)
      : 'free';
    const guidePoints = points(feature.guidePoints);
    if (edgeCondition !== 'free' && guidePoints.length === 0) {
      warnings.push(
        `${edgeCondition} edge condition without guide points domes from boundary only`,
      );
    }
    out.edgeCondition = edgeCondition;
    out.guidePoints = guidePoints;
    out.z = finite(feature.z, 0);
  }
  if (kind === 'ruledSurface') {
    const sections = Array.isArray(feature.sections) ? feature.sections : [];
    if (sections.length !== 2) warnings.push('ruled surface needs exactly two sections');
    out.directionType = RULED_DIRECTION_TYPES.includes(
      feature.directionType as CadRuledDirectionType,
    )
      ? feature.directionType
      : 'normal';
    out.sectionCount = sections.length;
  }
  if (kind === 'trimSurface' || kind === 'splitSurface') {
    out.plane = (SURFACE_PLANES as readonly string[]).includes(feature.plane as string)
      ? feature.plane
      : 'XY';
    out.offset = finite(feature.offset, 0);
    if (kind === 'trimSurface') {
      out.keep = SURFACE_KEEPS.includes(feature.keep as CadSurfaceKeep) ? feature.keep : 'positive';
    }
  }
  if (kind === 'extendSurface') {
    const distance = finite(feature.distance, 0);
    if (distance === 0) warnings.push('extend distance must be non-zero');
    out.distance = distance;
    out.extensionType = SURFACE_EXTENSION_TYPES.includes(
      feature.extensionType as CadSurfaceExtensionType,
    )
      ? feature.extensionType
      : 'natural';
  }
  if (kind === 'surfaceFillet') {
    const radius = finite(feature.radius, 0);
    if (radius <= 0) warnings.push('surface fillet radius must be positive');
    out.radius = radius;
  }
  if (kind === 'surfaceChamfer') {
    const distance = finite(feature.distance, 0);
    if (distance <= 0) warnings.push('surface chamfer distance must be positive');
    out.distance = distance;
  }
  return out;
}

export interface ContinuityReport {
  grade: 'G0' | 'G1' | 'G2' | 'broken';
  gapMm: number;
  angleDeg: number;
  curvatureDelta: number;
  verdict: string;
}

/** G0/G1/G2 continuity from edge gap, tangent angle, curvature delta. */
export function continuityReport(input: {
  gapMm?: number | undefined;
  angleDeg?: number | undefined;
  curvatureDelta?: number | undefined;
}): ContinuityReport {
  const gapMm = Math.abs(finite(input.gapMm, 0));
  const angleDeg = Math.abs(finite(input.angleDeg, 0));
  const curvatureDelta = Math.abs(finite(input.curvatureDelta, 0));
  const grade =
    gapMm > 0.01 ? 'broken' : angleDeg > 0.5 ? 'G0' : curvatureDelta > 0.01 ? 'G1' : 'G2';
  const verdict =
    grade === 'broken'
      ? `edge gap ${gapMm.toFixed(3)} mm exceeds stitch tolerance`
      : grade === 'G0'
        ? `positional only: ${angleDeg.toFixed(2)}° tangent break`
        : grade === 'G1'
          ? `tangent continuous, curvature delta ${curvatureDelta.toFixed(4)}`
          : 'curvature continuous';
  return { grade, gapMm, angleDeg, curvatureDelta, verdict };
}

/** Zebra stripe / curvature-comb analysis plan for a sheet. */
export function zebraPlan(input: {
  stripeCount?: number | undefined;
  angleDeg?: number | undefined;
  combScale?: number | undefined;
}) {
  const stripeCount = Math.min(200, Math.max(2, Math.round(finite(input.stripeCount, 24))));
  const angleDeg = finite(input.angleDeg, 45) % 180;
  const combScale = Math.max(0, finite(input.combScale, 1));
  return {
    stripeCount,
    angleDeg,
    combScale,
    // Stripe breaks at an edge reveal G1 breaks; spacing change G2.
    reads: ['stripe alignment across edge = G1', 'stripe spacing continuity = G2'],
  };
}

/** Project a 3D curve onto an origin plane (offset along its normal). */
export function projectCurve(input: {
  points?: unknown | undefined;
  plane?: string | undefined;
  offset?: number | undefined;
}) {
  const plane = (SURFACE_PLANES as readonly string[]).includes(input.plane ?? '')
    ? (input.plane as string)
    : 'XY';
  const offset = finite(input.offset, 0);
  const axis = plane === 'XY' ? 2 : plane === 'XZ' ? 1 : 0;
  const projected = points(input.points).map((p) => {
    const q: Vec3 = [...p];
    q[axis] = offset;
    return q;
  });
  return { plane, offset, points: projected, length: pathLength(projected) };
}

/**
 * Wrap a flat curve (x = arc length, y = height) onto a cylinder of
 * the given radius about Z: arc-length preserving.
 */
export function wrapCurve(input: { points?: unknown | undefined; radius?: number | undefined }) {
  const radius = Math.max(0.001, finite(input.radius, 10));
  const wrapped = points(input.points).map((p): Vec3 => {
    const theta = p[0] / radius;
    return [radius * Math.sin(theta), p[1], radius * (Math.cos(theta) - 1)];
  });
  return { radius, points: wrapped, length: pathLength(wrapped) };
}

/**
 * Silhouette split line: points where the surface normal is
 * perpendicular to the pull direction (mould parting estimate from
 * sampled points + normals).
 */
export function silhouetteSplitLine(input: {
  samples?: Array<{ point?: unknown | undefined; normal?: unknown | undefined }> | undefined;
  pullDirection?: unknown | undefined;
}) {
  const pull = vec(input.pullDirection) ?? [0, 0, 1];
  const pullLen = Math.hypot(...pull) || 1;
  const unit = pull.map((v) => v / pullLen) as Vec3;
  const samples = Array.isArray(input.samples) ? input.samples.slice(0, 4096) : [];
  const line: Vec3[] = [];
  for (const sample of samples) {
    const point = vec(sample?.point);
    const normal = vec(sample?.normal);
    if (!point || !normal) continue;
    const nLen = Math.hypot(...normal) || 1;
    const dot = (normal[0] * unit[0] + normal[1] * unit[1] + normal[2] * unit[2]) / nLen;
    if (Math.abs(dot) < 0.05) line.push(point);
  }
  return { pullDirection: unit, sampleCount: samples.length, points: line };
}

/** Surface-body browser inventory from design features (§5). */
export function surfaceBrowser(features: Array<Record<string, unknown>>) {
  const bodies = features
    .filter((f) => (SURFACE_OPERATIONS as readonly string[]).includes(f.kind as string))
    .map((f, index) => ({
      index,
      id: typeof f.id === 'string' ? f.id : `surface-${index + 1}`,
      name: typeof f.name === 'string' ? f.name : (f.kind as string),
      kind: f.kind as string,
      visible: f.visible !== false,
      appearance: typeof f.appearance === 'string' ? f.appearance : null,
    }));
  return { bodies, count: bodies.length, visibleCount: bodies.filter((b) => b.visible).length };
}
