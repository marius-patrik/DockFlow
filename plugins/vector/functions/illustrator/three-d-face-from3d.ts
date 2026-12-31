import type { ThreeDParams, Vec } from './model';
import { shadeForNormal } from './shade-for-normal';
import type { ThreeDFace, Vec3 } from './three-d';
import { cross3 } from './three-d-cross3';
import { norm3 } from './three-d-norm3';
import { project } from './three-d-project';
import { sub3 } from './three-d-sub3';

export function faceFrom3d(
  points: Vec3[],
  params: ThreeDParams,
  centre: Vec,
  role: ThreeDFace['role'],
): ThreeDFace {
  const origin: Vec3 = { x: 0, y: 0, z: 0 };
  const normal = norm3(
    cross3(
      sub3(points[1] ?? origin, points[0] ?? origin),
      sub3(points[2] ?? origin, points[0] ?? origin),
    ),
  );
  return {
    points: points.map((p) => project(p, params, centre)),
    shade: shadeForNormal(normal, params),
    role,
    depth: points.reduce((sum, p) => sum + p.z, 0) / points.length,
  };
}
