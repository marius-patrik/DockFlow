import { normalize } from './normalize';
import type { CadCameraPose, CadVec3 } from './viewport-types';

/** ViewCube pick: face/edge/corner signs (-1/0/1 per axis) → pose. */
export function viewCubePose(
  signs: [number, number, number],
  current: CadCameraPose,
): CadCameraPose {
  const direction = normalize([Math.sign(signs[0]), Math.sign(signs[1]), Math.sign(signs[2])]);
  const up: CadVec3 = Math.abs(direction[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  return { direction, up, target: current.target, distance: current.distance };
}
