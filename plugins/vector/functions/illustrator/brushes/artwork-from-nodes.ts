import {
  type BrushArtwork,
  defaultAppearance,
  nodeBounds,
  nodeSubpaths,
  type VectorNode,
} from '../model';

/** Snapshot selected artwork as brush artwork (scatter/art/pattern). */
export function artworkFromNodes(nodes: VectorNode[]): BrushArtwork | null {
  if (nodes.length === 0) return null;
  const boxes = nodes.map((node) => nodeBounds(node));
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const width = Math.max(...boxes.map((b) => b.x + b.width)) - x || 1;
  const height = Math.max(...boxes.map((b) => b.y + b.height)) - y || 1;
  const subpaths = nodes.flatMap((node) =>
    nodeSubpaths(node).map((sp) => ({
      closed: sp.closed,
      anchors: sp.anchors.map((a) => ({
        point: { x: a.point.x - x, y: a.point.y - y },
        inHandle: a.inHandle ? { x: a.inHandle.x - x, y: a.inHandle.y - y } : undefined,
        outHandle: a.outHandle ? { x: a.outHandle.x - x, y: a.outHandle.y - y } : undefined,
        smooth: a.smooth,
      })),
    })),
  );
  return {
    subpaths,
    appearance: structuredClone(nodes[0]?.appearance ?? defaultAppearance()),
    width,
    height,
  };
}
