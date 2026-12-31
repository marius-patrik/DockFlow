import type { ThreeDParams, Vec } from './model';
import type { Vec3 } from './three-d';

export function project(p: Vec3, params: ThreeDParams, centre: Vec): Vec {
  const focal = 1200 - params.perspective * 8;
  const scale = focal / Math.max(80, focal - p.z);
  return {
    x: centre.x + (p.x - centre.x) * scale,
    y: centre.y + (p.y - centre.y) * scale,
  };
}
