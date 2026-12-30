import type { CadDrawingView, CadRecomputeResult } from '../../cad-types';
import type { Vec2, Vec3, ViewBasis } from './drawing-types';
import { project } from './project';
import type { ViewTransform } from './view-context';

export function viewTransform(
  view: CadDrawingView,
  basis: ViewBasis,
  bbox: CadRecomputeResult['mass']['bbox'],
): ViewTransform {
  const centreModel: Vec3 = [
    (bbox.min[0] + bbox.max[0]) / 2,
    (bbox.min[1] + bbox.max[1]) / 2,
    (bbox.min[2] + bbox.max[2]) / 2,
  ];
  const centre = project(centreModel, basis).xy;
  const toSheet = (xy: Vec2): Vec2 => [
    view.position[0] + (xy[0] - centre[0]) * view.scale,
    view.position[1] + (xy[1] - centre[1]) * view.scale,
  ];
  return {
    basis,
    centre,
    position: view.position,
    scale: view.scale,
    toSheet,
    projectToSheet: (point) => toSheet(project(point, basis).xy),
  };
}
