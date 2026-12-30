import { findGroup } from './live-paint-find-group';
import { replaceNodes } from './live-paint-replace-nodes';
import { nodeBounds, type Paint, type Vec, type VectorDocument } from './model';
import { setProxyPaint } from './set-proxy-paint';

/** Edit a recognised Shaper shape: move, resize (scale about centre), recolour. */
export function editShaperShape(
  doc: VectorDocument,
  groupId: string,
  childId: string,
  edit: {
    dx?: number | undefined;
    dy?: number | undefined;
    scale?: number | undefined;
    fill?: Paint | undefined;
  },
): VectorDocument {
  const group = findGroup(doc, groupId);
  if (!group?.shaper) return doc;
  const children = group.children.map((child) => {
    if (child.id !== childId) return child;
    let next = child;
    if (edit.fill)
      next = { ...next, appearance: setProxyPaint(next.appearance, 'fill', edit.fill) };
    const bounds = nodeBounds(next);
    const centre = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
    const scale = edit.scale ?? 1;
    const map = (p: Vec): Vec => ({
      x: centre.x + (p.x - centre.x) * scale + (edit.dx ?? 0),
      y: centre.y + (p.y - centre.y) * scale + (edit.dy ?? 0),
    });
    if (next.kind === 'shape') {
      const tl = map({ x: next.x, y: next.y });
      next = { ...next, x: tl.x, y: tl.y, width: next.width * scale, height: next.height * scale };
    } else if (next.kind === 'path') {
      next = {
        ...next,
        subpaths: next.subpaths.map((sp) => ({
          closed: sp.closed,
          anchors: sp.anchors.map((a) => ({
            point: map(a.point),
            inHandle: a.inHandle ? map(a.inHandle) : undefined,
            outHandle: a.outHandle ? map(a.outHandle) : undefined,
            smooth: a.smooth,
          })),
        })),
      };
    }
    return next;
  });
  return replaceNodes(doc, [groupId], [{ ...group, children }]);
}
