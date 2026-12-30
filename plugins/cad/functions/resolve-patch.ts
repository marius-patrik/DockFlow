import type { CadPatchEdgeCondition, CadPatchFeature } from '../cad-types';
import { cleanPolyline } from './clean-polyline';
import { EDGE_CONDITIONS, type ResolvedPatch, type Vec3 } from './surfaces';
import { add } from './surfaces-add';
import { length } from './surfaces-length';
import { scale } from './surfaces-scale';
import { sub } from './surfaces-sub';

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
