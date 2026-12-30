import type { SketchPoint } from './sketch-geometry';
import type { SketchFrame, Vec3 } from './sketch-planes';
import { dot3 } from './sketch-planes-dot3';
import { sub3 } from './sketch-planes-sub3';

/** World 3D point → sketch-local 2D (orthogonal projection). */
export function worldPointToSketch(frame: SketchFrame, p: Vec3): SketchPoint {
  const d = sub3(p, frame.origin);
  return [dot3(d, frame.xAxis), dot3(d, frame.yAxis)];
}
