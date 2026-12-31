import type { VectorDocument, VectorNode } from './model';

export function replaceNodes(
  doc: VectorDocument,
  ids: string[],
  replacement: VectorNode[],
): VectorDocument {
  const idSet = new Set(ids);
  const at = doc.nodes.findIndex((n) => idSet.has(n.id));
  const nodes = doc.nodes.filter((n) => !idSet.has(n.id));
  nodes.splice(at < 0 ? nodes.length : at, 0, ...replacement);
  return { ...doc, nodes };
}
