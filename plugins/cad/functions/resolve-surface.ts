import type {
  CadPatchEdgeCondition,
  CadRuledDirectionType,
  CadSurfaceExtensionType,
  CadSurfaceKeep,
} from '../cad-types';
import {
  PATCH_EDGE_CONDITIONS,
  type ResolvedSurface,
  RULED_DIRECTION_TYPES,
  SURFACE_EXTENSION_TYPES,
  SURFACE_KEEPS,
  SURFACE_OPERATIONS,
  SURFACE_PLANES,
} from './surface';
import { finite } from './surface-finite';
import { pathLength } from './surface-path-length';
import { points } from './surface-points';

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
