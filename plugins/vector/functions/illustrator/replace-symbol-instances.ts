import type { VectorDocument, VectorNode } from './model';

/** Replace selected instances with another symbol, preserving transform. */
export function replaceSymbolInstances(
  doc: VectorDocument,
  ids: string[],
  symbolId: string,
): VectorDocument {
  const symbol = doc.symbols.find((s) => s.id === symbolId);
  if (!symbol) return doc;
  const mapNode = (node: VectorNode): VectorNode => {
    if (node.kind === 'group') return { ...node, children: node.children.map(mapNode) };
    if (node.kind === 'symbol' && ids.includes(node.id)) {
      return { ...node, symbolId, name: symbol.name, overrides: undefined };
    }
    return node;
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}
