import { add } from './add';
import type { SketchPoint } from './part-01';
import { sub } from './sub';

export const rotatePt = (p: SketchPoint, centre: SketchPoint, deg: number): SketchPoint => {
  const r = (deg * Math.PI) / 180;
  const d = sub(p, centre);
  return add(centre, [
    d[0] * Math.cos(r) - d[1] * Math.sin(r),
    d[0] * Math.sin(r) + d[1] * Math.cos(r),
  ]);
};
