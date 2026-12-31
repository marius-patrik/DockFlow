import { applyMatrix } from './apply-matrix';
import type { Subpath, Vec } from './model';
import type { Matrix } from './path-ops';

export function transformSubpaths(subpaths: Subpath[], m: Matrix): Subpath[] {
  const move = (v?: Vec) => (v ? applyMatrix(m, v) : undefined);
  return subpaths.map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      ...a,
      point: applyMatrix(m, a.point),
      inHandle: move(a.inHandle),
      outHandle: move(a.outHandle),
    })),
  }));
}
