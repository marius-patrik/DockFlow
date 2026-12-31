import { flattenSubpath, type GuideDef, newId, nodeSubpaths, type VectorNode } from './model';

/** Make Guides: selected paths become path-shaped guides. */
export function guidesFromNodes(nodes: VectorNode[]): GuideDef[] {
  return nodes.flatMap((node) =>
    nodeSubpaths(node)
      .filter((sp) => sp.anchors.length >= 2)
      .map((sp) => {
        const points = flattenSubpath(sp);
        return {
          id: newId('guide'),
          orientation: 'horizontal' as const,
          position: points[0]?.y ?? 0,
          points,
          closed: sp.closed,
        };
      }),
  );
}
