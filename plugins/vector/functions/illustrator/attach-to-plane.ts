import {
  nodeBounds,
  nodeSubpaths,
  type PerspectiveGrid,
  type Subpath,
  type Vec,
  type VectorNode,
} from './model';
import { planePoint } from './plane-point';
import { planeQuad } from './plane-quad';

/**
 * Attach artwork to a plane: node bounds map from the unit square, so the
 * object is re-projected as if drawn on that plane. Paths/shapes/text
 * outlines map point-wise; images/symbols become their projected box path
 * (release-with-perspective keeps the projected geometry).
 */
export function attachToPlane(
  node: VectorNode,
  grid: PerspectiveGrid,
  plane: PerspectiveGrid['activePlane'],
  artboard: { x: number; y: number; width: number; height: number },
): VectorNode {
  const quad = planeQuad(grid, plane, artboard);
  const bounds = nodeBounds(node);
  const map = (p: Vec): Vec => {
    const u = bounds.width === 0 ? 0.5 : (p.x - bounds.x) / bounds.width;
    const v = bounds.height === 0 ? 0.5 : 1 - (p.y - bounds.y) / bounds.height;
    // Keep the object's centre anchored: blend plane coords around centre.
    return planePoint(quad, 0.25 + u * 0.5, 0.25 + v * 0.5);
  };
  const subpaths: Subpath[] = nodeSubpaths(node).map((sp) => ({
    closed: sp.closed,
    anchors: sp.anchors.map((a) => ({
      point: map(a.point),
      inHandle: a.inHandle ? map(a.inHandle) : undefined,
      outHandle: a.outHandle ? map(a.outHandle) : undefined,
      smooth: a.smooth,
    })),
  }));
  return {
    kind: 'path',
    id: node.id,
    name: `${node.name} (perspective ${plane})`,
    subpaths,
    appearance: node.appearance,
    visible: node.visible,
    locked: node.locked,
  };
}
