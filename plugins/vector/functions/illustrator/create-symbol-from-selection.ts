import { newId, type SymbolDef, type SymbolNode, type VectorDocument } from './model';
import { symbolBounds } from './symbol-bounds';

/** New symbol from selected artwork; selection becomes an instance. */
export function createSymbolFromSelection(
  doc: VectorDocument,
  ids: string[],
  name: string,
  kind: 'static' | 'dynamic',
): { document: VectorDocument; symbol: SymbolDef; instanceId: string } {
  const selected = doc.nodes.filter((n) => ids.includes(n.id));
  const symbol: SymbolDef = {
    id: newId('symbol'),
    name,
    kind,
    exportType: 'graphic',
    registration: 4,
    nodes: selected.map((n) => structuredClone(n)),
  };
  const bounds = symbolBounds(symbol);
  const instance: SymbolNode = {
    kind: 'symbol',
    id: newId('symbol-instance'),
    name,
    symbolId: symbol.id,
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
  };
  const firstIndex = doc.nodes.findIndex((n) => ids.includes(n.id));
  const rest = doc.nodes.filter((n) => !ids.includes(n.id));
  const nodes = [...rest];
  nodes.splice(Math.max(0, firstIndex), 0, instance);
  return {
    document: { ...doc, symbols: [...doc.symbols, symbol], nodes },
    symbol,
    instanceId: instance.id,
  };
}
