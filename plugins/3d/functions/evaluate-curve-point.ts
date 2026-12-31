import { nextCurveId } from './evaluate-curve-next-curve-id';
import type { BlenderCurvePoint, CurveHandleType, Vec3 } from './scene-types';

export function point(
  co: Vec3,
  handleType: CurveHandleType = 'auto',
  extra: Partial<BlenderCurvePoint> = {},
): BlenderCurvePoint {
  return { id: nextCurveId('point'), co, handleType, radius: 1, tilt: 0, weight: 1, ...extra };
}
