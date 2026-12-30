import type { CadAxis } from '../../cad-types';
import { add } from './add';
import { cross } from './cross';
import { dot } from './dot';
import type { Vec3 } from './form-types';
import { scale } from './scale';
import { sub } from './sub';

export const rotateAbout = (point: Vec3, centre: Vec3, axis: CadAxis, degrees: number): Vec3 => {
  const axisVec: Vec3 = axis === 'x' ? [1, 0, 0] : axis === 'y' ? [0, 1, 0] : [0, 0, 1];
  const rad = (degrees * Math.PI) / 180;
  const rel = sub(point, centre);
  return add(
    centre,
    add(
      add(scale(rel, Math.cos(rad)), scale(cross(axisVec, rel), Math.sin(rad))),
      scale(axisVec, dot(axisVec, rel) * (1 - Math.cos(rad))),
    ),
  );
};
