import { newId, type SymbolDef, type VectorDocument } from './model';

export function duplicateSymbol(doc: VectorDocument, symbolId: string): VectorDocument {
  const symbol = doc.symbols.find((s) => s.id === symbolId);
  if (!symbol) return doc;
  const copy: SymbolDef = {
    ...structuredClone(symbol),
    id: newId('symbol'),
    name: `${symbol.name} copy`,
    builtin: false,
  };
  return { ...doc, symbols: [...doc.symbols, copy] };
}
