import type { VectorNode } from '../model';
import { dist } from './dist';
import type { PenAnchorInput } from './drawing-types';
import { penAnchor } from './pen-anchor';

/**
 * Continue an existing open path from one endpoint with new pen
 * anchors; closing on the far endpoint (within tolerance) closes it.
 */
export function continuePenPath(
  node: VectorNode,
  subpathIndex: number,
  atStart: boolean,
  inputs: PenAnchorInput[],
  closeTolerance = 6,
): VectorNode {
  if (node.kind !== 'path') return node;
  const subpaths = node.subpaths.map((sp, i) => {
    if (i !== subpathIndex || sp.closed) return sp;
    const added = inputs.map(penAnchor);
    let anchors = atStart
      ? [
          ...added.reverse().map((a) => ({
            ...a,
            inHandle: a.outHandle,
            outHandle: a.inHandle,
          })),
          ...sp.anchors,
        ]
      : [...sp.anchors, ...added];
    let closed = false;
    const firstAnchor = anchors[0];
    const lastAnchor = anchors[anchors.length - 1];
    if (
      anchors.length > 2 &&
      firstAnchor &&
      lastAnchor &&
      dist(firstAnchor.point, lastAnchor.point) <= closeTolerance
    ) {
      anchors = anchors.slice(0, -1);
      closed = true;
    }
    return { closed, anchors };
  });
  return { ...node, subpaths };
}
