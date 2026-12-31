import type { SketchPoint } from './sketch-geometry';
import type { SketchFrame, Vec3 } from './sketch-planes';

/** Sketch-local 2D point → world 3D on the frame. */
export function sketchPointToWorld(frame: SketchFrame, p: SketchPoint): Vec3 {
  return [
    frame.origin[0] + frame.xAxis[0] * p[0] + frame.yAxis[0] * p[1],
    frame.origin[1] + frame.xAxis[1] * p[0] + frame.yAxis[1] * p[1],
    frame.origin[2] + frame.xAxis[2] * p[0] + frame.yAxis[2] * p[1],
  ];
}
