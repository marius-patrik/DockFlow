import { computeEdges } from './compute-edges';
import { computeFaces } from './compute-faces';
import { findGroup } from './live-paint-find-group';
import { replaceNodes } from './live-paint-replace-nodes';
import {
  defaultAppearance,
  type LivePaintFace,
  type LivePaintGapSize,
  newId,
  type VectorDocument,
} from './model';
import type { ClipperLike } from './pathfinder';
import { pointInFace } from './point-in-face';
import { proxyPaint } from './proxy-paint';
import { resolveGap } from './resolve-gap';

/** Change gap options and recompute the subdivision, keeping paints by overlap. */
export function setLivePaintGap(
  c: ClipperLike,
  doc: VectorDocument,
  groupId: string,
  gapSize: LivePaintGapSize,
  customGap = 0,
): VectorDocument {
  const group = findGroup(doc, groupId);
  if (!group?.livePaint) return doc;
  const gap = resolveGap(gapSize, customGap);
  const old = group.livePaint;
  const faces: LivePaintFace[] = computeFaces(c, group.children, gap).map((face) => {
    const outerRing = face.rings[0] ?? [];
    const centre = outerRing.reduce(
      (acc, p) => ({
        x: acc.x + p.x / (outerRing.length || 1),
        y: acc.y + p.y / (outerRing.length || 1),
      }),
      { x: 0, y: 0 },
    );
    const previous = old.faces.find((f) => pointInFace(centre, f.rings));
    const fill = previous
      ? previous.fill
      : proxyPaint(group.children[face.operand]?.appearance ?? defaultAppearance(), 'fill');
    return {
      id: newId('face'),
      rings: face.rings,
      fill: !fill || fill.type === 'none' ? null : structuredClone(fill),
    };
  });
  return replaceNodes(
    doc,
    [groupId],
    [
      {
        ...group,
        livePaint: { gapSize, gap, faces, edges: computeEdges(group.children, gap) },
      },
    ],
  );
}
