import { fillItem, type Subpath, solidPaint } from '../model';
import type { LeafNode } from './evaluate-types';
import { toPathNode } from './to-path-node';

export function silhouetteNode(
  node: LeafNode,
  subpaths: Subpath[],
  color: string,
  opacity: number,
): LeafNode {
  return toPathNode(node, subpaths, {
    items: [fillItem(solidPaint(color))],
    opacity: Math.max(0, Math.min(1, opacity)),
  });
}
