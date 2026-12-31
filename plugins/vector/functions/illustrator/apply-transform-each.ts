import { cloneNodeWithNewIds } from './clone-node-with-new-ids';
import type { VectorDocument } from './model';
import type { TransformEachOptions } from './path-ops';
import { transformEach } from './transform-each';

export function applyTransformEach(
  doc: VectorDocument,
  ids: string[],
  options: TransformEachOptions & { copy?: boolean | undefined },
): { document: VectorDocument; nodeIds: string[] } {
  const set = new Set(ids);
  const targets = doc.nodes.filter((n) => set.has(n.id));
  if (targets.length === 0) return { document: doc, nodeIds: [] };
  if (options.copy) {
    const copies = transformEach(
      targets.map((n) => cloneNodeWithNewIds(n)),
      options,
    );
    const index = Math.max(...targets.map((n) => doc.nodes.indexOf(n))) + 1;
    return {
      document: {
        ...doc,
        nodes: [...doc.nodes.slice(0, index), ...copies, ...doc.nodes.slice(index)],
      },
      nodeIds: copies.map((c) => c.id),
    };
  }
  const done = new Map(transformEach(targets, options).map((n) => [n.id, n]));
  return {
    document: { ...doc, nodes: doc.nodes.map((n) => done.get(n.id) ?? n) },
    nodeIds: ids,
  };
}
