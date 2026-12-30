import { newId, type SymbolNode, type VectorDocument } from './model';
import { symbolBounds } from './symbol-bounds';

/** Place an instance centred at a point (registration point honoured). */
export function placeSymbolInstance(
  doc: VectorDocument,
  symbolId: string,
  at: { x: number; y: number },
): { document: VectorDocument; instanceId: string } {
  const symbol = doc.symbols.find((s) => s.id === symbolId);
  if (!symbol) return { document: doc, instanceId: '' };
  const bounds = symbolBounds(symbol);
  const regX = (symbol.registration % 3) / 2;
  const regY = Math.floor(symbol.registration / 3) / 2;
  const instance: SymbolNode = {
    kind: 'symbol',
    id: newId('symbol-instance'),
    name: symbol.name,
    symbolId,
    x: at.x - bounds.width * regX,
    y: at.y - bounds.height * regY,
    width: bounds.width,
    height: bounds.height,
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
  };
  return { document: { ...doc, nodes: [...doc.nodes, instance] }, instanceId: instance.id };
}
