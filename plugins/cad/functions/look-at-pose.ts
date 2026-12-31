import { normalize } from './normalize';
import type { CadCameraPose, CadVec3 } from './viewport-types';

/** Look-at: camera along the given face/sketch normal. */
export function lookAtPose(normal: CadVec3, current: CadCameraPose): CadCameraPose {
  const direction = normalize(normal);
  const up: CadVec3 = Math.abs(direction[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  return { direction, up, target: current.target, distance: current.distance };
}
