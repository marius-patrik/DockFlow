import type { VectorDocument } from './model';

/** Redefine a symbol from selected artwork (instances update live). */
export function redefineSymbol(
  doc: VectorDocument,
  symbolId: string,
  ids: string[],
): VectorDocument {
  const selected = doc.nodes.filter((n) => ids.includes(n.id));
  if (selected.length === 0) return doc;
  return {
    ...doc,
    symbols: doc.symbols.map((s) =>
      s.id === symbolId ? { ...s, nodes: selected.map((n) => structuredClone(n)) } : s,
    ),
  };
}
