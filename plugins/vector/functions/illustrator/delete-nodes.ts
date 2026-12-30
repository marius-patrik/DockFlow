import type { VectorDocument, VectorNode } from './model';

/** Delete objects (any depth; empty groups left behind are pruned). */
export function deleteNodes(doc: VectorDocument, ids: string[]): VectorDocument {
  const set = new Set(ids);
  const prune = (nodes: VectorNode[]): VectorNode[] =>
    nodes
      .filter((n) => !set.has(n.id))
      .map((n) => (n.kind === 'group' ? { ...n, children: prune(n.children) } : n))
      .filter((n) => n.kind !== 'group' || n.children.length > 0 || n.clip);
  return { ...doc, nodes: prune(doc.nodes) };
}
