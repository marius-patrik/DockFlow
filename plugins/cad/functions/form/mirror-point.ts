import { type FormState, PLANE_AXIS, type Vec3 } from './form-types';

export function mirrorPoint(p: Vec3, symmetry: NonNullable<FormState['symmetry']>): Vec3 {
  const axis = PLANE_AXIS[symmetry.plane];
  const out: Vec3 = [...p];
  out[axis] = 2 * symmetry.offset - (out[axis] as number);
  return out;
}
