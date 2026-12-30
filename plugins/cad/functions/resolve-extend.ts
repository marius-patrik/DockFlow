import type { CadExtendEdge, CadExtendSurfaceFeature, CadExtendType } from '../cad-types';
import { cleanPolyline } from './clean-polyline';
import {
  EXTEND_DIRECTIONS,
  EXTEND_EDGES,
  EXTEND_TYPES,
  type ResolvedExtend,
  type Vec3,
} from './surfaces';
import { add } from './surfaces-add';
import { dot } from './surfaces-dot';
import { finite } from './surfaces-finite';
import { isVec } from './surfaces-is-vec';
import { scale } from './surfaces-scale';
import { sub } from './surfaces-sub';
import { unit } from './surfaces-unit';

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
