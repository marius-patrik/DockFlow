import type { Anchor, Subpath } from '../model';
import { apply } from './apply';
import { IDENTITY, type Matrix } from './svg-types';

export function transformSubpaths(subpaths: Subpath[], m: Matrix): Subpath[] {
  if (m === IDENTITY) return subpaths;
  const mapAnchor = (a: Anchor): Anchor => ({
    point: apply(m, a.point),
    inHandle: a.inHandle ? apply(m, a.inHandle) : undefined,
    outHandle: a.outHandle ? apply(m, a.outHandle) : undefined,
    smooth: a.smooth,
  });
  return subpaths.map((sp) => ({ closed: sp.closed, anchors: sp.anchors.map(mapAnchor) }));
}
