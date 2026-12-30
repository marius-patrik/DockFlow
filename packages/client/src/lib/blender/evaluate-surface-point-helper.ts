import { nextSurfaceId } from './evaluate-surface-next-surface-id';
import type { BlenderSurfacePoint, Vec3 } from './scene-types';

export const point = (co: Vec3, weight = 1): BlenderSurfacePoint => ({
  id: nextSurfaceId(),
  co,
  weight,
});
