import type { CadDrawingView } from '../../cad-types';
import { basisFromNormal } from './basis-from-normal';
import { ORIENTATION_NORMALS, type Vec3, type ViewBasis } from './drawing-types';
import { scale3 } from './scale3';

export function viewBasis(view: CadDrawingView, views: CadDrawingView[]): ViewBasis {
  if (view.kind === 'projected' && view.parentViewId) {
    const parent = views.find((v) => v.id === view.parentViewId);
    if (parent) {
      const p = viewBasis({ ...parent, kind: 'base' }, views);
      switch (view.projectedDirection ?? 'right') {
        case 'right':
          return { u: scale3(p.w, -1), v: p.v, w: p.u };
        case 'left':
          return { u: p.w, v: p.v, w: scale3(p.u, -1) };
        case 'up':
          return { u: p.u, v: scale3(p.w, -1), w: p.v };
        case 'down':
          return { u: p.u, v: p.w, w: scale3(p.v, -1) };
      }
    }
  }
  const normal = view.normal ?? ORIENTATION_NORMALS[view.orientation] ?? [0, -1, 0];
  const up: Vec3 =
    view.up ??
    (view.orientation === 'top'
      ? [0, 1, 0]
      : view.orientation === 'bottom'
        ? [0, -1, 0]
        : [0, 0, 1]);
  return basisFromNormal(normal, up);
}
