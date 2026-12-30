import { closeGaps } from './close-gaps';
import { flattenSubpath, nodeSubpaths, type VectorNode } from './model';
import type { Ring } from './pathfinder';
import { ringArea } from './ring-area';

/** Closed rings of a node (gap-bridged), as Clipper operand rings. */
export function nodeFaceRings(node: VectorNode, gap = 0): Ring[] {
  return closeGaps(nodeSubpaths(node), gap)
    .filter((sp) => sp.closed)
    .map((sp) => flattenSubpath(sp).map((p) => [p.x, p.y] as [number, number]))
    .filter((ring) => ring.length >= 3 && Math.abs(ringArea(ring)) > 0.01);
}
