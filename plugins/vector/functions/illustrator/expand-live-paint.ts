import { boolRings } from './bool-rings';
import { findGroup } from './live-paint-find-group';
import { replaceNodes } from './live-paint-replace-nodes';
import { ringsToSubpaths } from './live-paint-rings-to-subpaths';
import {
  fillItem,
  type LivePaintFace,
  newId,
  strokeItem,
  type VectorDocument,
  type VectorNode,
} from './model';
import type { ClipperLike, Ring } from './pathfinder';

/**
 * Expand a Live Paint group to regular paths: painted faces become
 * filled paths (adjacent same-fill faces merge when asked), painted
 * edges become stroked paths.
 */
export function expandLivePaint(
  c: ClipperLike,
  doc: VectorDocument,
  groupId: string,
  mergeSameFill = true,
): { document: VectorDocument; nodeIds: string[] } {
  const group = findGroup(doc, groupId);
  if (!group?.livePaint) return { document: doc, nodeIds: [] };
  const spec = group.livePaint;
  const nodes: VectorNode[] = [];
  const painted = spec.faces.filter((f) => f.fill);
  const byFill = new Map<string, LivePaintFace[]>();
  for (const face of painted) {
    const key = mergeSameFill ? JSON.stringify(face.fill) : face.id;
    byFill.set(key, [...(byFill.get(key) ?? []), face]);
  }
  for (const groupFaces of byFill.values()) {
    let rings: Ring[] = groupFaces.flatMap((f) =>
      f.rings.map((ring) => ring.map((p) => [p.x, p.y] as [number, number])),
    );
    if (mergeSameFill && groupFaces.length > 1) rings = boolRings(c, 'union', rings, []);
    const firstFace = groupFaces[0];
    if (!firstFace?.fill) continue;
    nodes.push({
      kind: 'path',
      id: newId(),
      name: 'Live Paint face',
      subpaths: ringsToSubpaths(rings.map((ring) => ring.map(([x, y]) => ({ x, y })))),
      fillRule: 'evenodd',
      appearance: { items: [fillItem(structuredClone(firstFace.fill))], opacity: 1 },
      visible: true,
      locked: false,
      layerId: group.layerId,
    });
  }
  for (const edge of spec.edges) {
    if (!edge.stroke) continue;
    nodes.push({
      kind: 'path',
      id: newId(),
      name: 'Live Paint edge',
      subpaths: [{ closed: false, anchors: edge.points.map((point) => ({ point })) }],
      appearance: {
        items: [strokeItem(structuredClone(edge.stroke), edge.weight)],
        opacity: 1,
      },
      visible: true,
      locked: false,
      layerId: group.layerId,
    });
  }
  return {
    document: replaceNodes(doc, [groupId], nodes),
    nodeIds: nodes.map((n) => n.id),
  };
}
