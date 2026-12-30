import { normalize } from './normalize';
import { HOME_POSE } from './viewport';
import type { CadCameraPose, CadStandardView, CadVec3 } from './viewport-types';

/** Standard-view pose keeping target + distance from the current pose. */
export function standardViewPose(
  view: CadStandardView,
  current: CadCameraPose,
  home: CadCameraPose = HOME_POSE,
): CadCameraPose {
  const directions: Record<Exclude<CadStandardView, 'home'>, CadVec3> = {
    front: [0, -1, 0],
    back: [0, 1, 0],
    left: [-1, 0, 0],
    right: [1, 0, 0],
    top: [0, 0, 1],
    bottom: [0, 0, -1],
    isometric: normalize([1, -1, 1]),
  };
  if (view === 'home') return { ...home, target: current.target };
  const direction = directions[view];
  const up: CadVec3 = Math.abs(direction[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1];
  return { direction, up, target: current.target, distance: current.distance };
}
