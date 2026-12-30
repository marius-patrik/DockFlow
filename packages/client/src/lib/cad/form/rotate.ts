import type { CadAxis } from '../../cad-types';
import { add } from './add';
import type { Vec3 } from './form-types';
import { sub } from './sub';

export function rotate(point: Vec3, axis: CadAxis, angleDeg: number, pivot: Vec3): Vec3 {
  const t = (angleDeg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const [x, y, z] = sub(point, pivot);
  const rotated: Vec3 =
    axis === 'x'
      ? [x, y * c - z * s, y * s + z * c]
      : axis === 'y'
        ? [x * c + z * s, y, -x * s + z * c]
        : [x * c - y * s, x * s + y * c, z];
  return add(rotated, pivot);
}
