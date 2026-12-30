import type { VectorDocument, VectorNode } from './model';

/** Expand a symbol set group to individually selectable instances. */
export function expandSymbolSet(doc: VectorDocument, ids: string[]): VectorDocument {
  const expand = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group' && node.symbolSet && ids.includes(node.id)) {
      return node.children;
    }
    if (node.kind === 'group') return [{ ...node, children: node.children.flatMap(expand) }];
    return [node];
  };
  return { ...doc, nodes: doc.nodes.flatMap(expand) };
}
