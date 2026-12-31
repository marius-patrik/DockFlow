import type { FlatNode } from './core-engine';
import { arr } from './core-engine-arr';
import { rec } from './core-engine-rec';
import { str } from './core-engine-str';
import type { VectorNode } from './model';

/** Flatten the node tree (paint order), bounded depth/count. */
export function flattenNodes(doc: unknown): FlatNode[] {
  const out: FlatNode[] = [];
  const walk = (nodes: unknown[], depth: number) => {
    if (depth > 32 || out.length > 50000) return;
    for (const raw of nodes) {
      const n = rec(raw);
      out.push({
        id: str(n.id),
        kind: str(n.kind) || 'unknown',
        name: str(n.name),
        depth,
        layerId: str(n.layerId),
        visible: n.visible !== false,
        locked: n.locked === true,
        node: raw as VectorNode,
      });
      walk(arr(n.children), depth + 1);
    }
  };
  walk(arr(rec(doc).nodes), 0);
  return out;
}
