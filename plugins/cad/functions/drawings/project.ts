import { dot } from './dot';
import type { ProjectedPoint, Vec3, ViewBasis } from './drawing-types';

export const project = (point: Vec3, basis: ViewBasis): ProjectedPoint => ({
  xy: [dot(point, basis.u), dot(point, basis.v)],
  depth: dot(point, basis.w),
  model: point,
});
