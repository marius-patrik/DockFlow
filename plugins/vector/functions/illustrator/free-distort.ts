import { boundsOf } from './bounds-of';
import {
  nodeSubpaths,
  type Subpath,
  type Vec,
  type VectorDocument,
  type VectorNode,
} from './model';
import { quadHomography } from './quad-homography';

function mapNodeGeometry(node: VectorNode, fn: (p: Vec) => Vec): VectorNode {
  if (node.kind === 'group')
    return { ...node, children: node.children.map((c) => mapNodeGeometry(c, fn)) };
  const subpaths: Subpath[] = nodeSubpaths(node).map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((anchor) => ({
      ...anchor,
      point: fn(anchor.point),
      inHandle: anchor.inHandle ? fn(anchor.inHandle) : undefined,
      outHandle: anchor.outHandle ? fn(anchor.outHandle) : undefined,
    })),
  }));
  return {
    kind: 'path',
    id: node.id,
    name: node.name,
    subpaths,
    fillRule: node.kind === 'path' ? node.fillRule : undefined,
    appearance: node.appearance,
    visible: node.visible,
    locked: node.locked,
  };
}

/** Free distort / perspective: map selection bounds corners to `quad`. */
export function freeDistort(
  doc: VectorDocument,
  ids: string[],
  quad: [Vec, Vec, Vec, Vec],
): VectorDocument {
  const set = new Set(ids);
  const targets = doc.nodes.filter((n) => set.has(n.id));
  const bounds = boundsOf(targets, 'geometric');
  if (!bounds || bounds.width === 0 || bounds.height === 0) return doc;
  const homography = quadHomography(quad);
  const fn = (p: Vec) =>
    homography({ x: (p.x - bounds.x) / bounds.width, y: (p.y - bounds.y) / bounds.height });
  return {
    ...doc,
    nodes: doc.nodes.map((n) => (set.has(n.id) ? mapNodeGeometry(n, fn) : n)),
  };
}
