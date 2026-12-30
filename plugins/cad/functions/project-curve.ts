import { SURFACE_PLANES, type Vec3 } from './surface';
import { finite } from './surface-finite';
import { pathLength } from './surface-path-length';
import { points } from './surface-points';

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
