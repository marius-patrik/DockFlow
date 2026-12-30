import type { CadBounds } from './viewport';
import { clamp } from './viewport-clamp';
import type { CadCameraPose } from './viewport-types';

/** Zoom fit / zoom-to-selection: frame bounds at the current direction. */
export function fitPose(bounds: CadBounds, current: CadCameraPose, fovDegrees = 45): CadCameraPose {
  const half = Math.max(bounds.diagonal / 2, 1);
  const distance = clamp(half / Math.tan(((fovDegrees / 2) * Math.PI) / 180), 1, 100000);
  return { ...current, target: bounds.centre, distance };
}
