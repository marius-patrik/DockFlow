import { faceCentroid } from './face-centroid';
import type { BlenderMesh, Vec3 } from './scene-types';
import type { SculptTrimMode } from './sculpt-advanced';
import { trimFaces } from './trim-faces';

/** Trim tools (slice 16): box removes faces inside an AABB, plane
 * removes faces beyond a plane, projectLine removes faces beyond
 * a plane through a line (point + direction, cut normal given) —
 * the silhouette cut. Boolean capping of the opening remains. */
export function applySculptTrim(
  mesh: BlenderMesh,
  mode: SculptTrimMode,
  options: {
    min?: Vec3 | undefined;
    max?: Vec3 | undefined;
    point?: Vec3 | undefined;
    normal?: Vec3 | undefined;
    invert?: boolean | undefined;
  } = {},
): BlenderMesh {
  const invert = options.invert === true;
  if (mode === 'box') {
    const min = options.min ?? [-0.5, -0.5, -0.5];
    const max = options.max ?? [0.5, 0.5, 0.5];
    return trimFaces(mesh, (face) => {
      const c = faceCentroid(mesh, face);
      const inside = c.every(
        (value, axis) => value >= (min[axis] as number) && value <= (max[axis] as number),
      );
      return invert ? !inside : inside;
    });
  }
  const point = options.point ?? [0, 0, 0];
  const raw = options.normal ?? [0, 1, 0];
  const length = Math.hypot(raw[0], raw[1], raw[2]) || 1;
  const normal: Vec3 = [raw[0] / length, raw[1] / length, raw[2] / length];
  return trimFaces(mesh, (face) => {
    const c = faceCentroid(mesh, face);
    const side =
      (c[0] - point[0]) * normal[0] + (c[1] - point[1]) * normal[1] + (c[2] - point[2]) * normal[2];
    return invert ? side < 0 : side > 0;
  });
}
