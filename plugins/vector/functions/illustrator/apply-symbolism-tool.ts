import { seededUnit } from './brushes';
import { newId, type SymbolNode, type VectorDocument, type VectorNode } from './model';
import { symbolBounds } from './symbol-bounds';
import type { SymbolismOptions, SymbolismTool } from './symbols';

/**
 * Symbolism tools (§12): sprayer creates a symbol set; the other tools
 * act on instances inside the brush diameter with falloff by distance.
 */
export function applySymbolismTool(
  doc: VectorDocument,
  tool: SymbolismTool,
  at: { x: number; y: number },
  options: SymbolismOptions,
): { document: VectorDocument; setId?: string } {
  const radius = options.diameter / 2;
  const intensity = options.intensity / 100;
  if (tool === 'sprayer') {
    const symbol = doc.symbols.find((s) => s.id === options.symbolId) ?? doc.symbols[0];
    if (!symbol) return { document: doc };
    const bounds = symbolBounds(symbol);
    const count = Math.max(1, Math.round((options.density / 100) * 24));
    const children: SymbolNode[] = Array.from({ length: count }, (_, i) => {
      const angle = seededUnit(i * 31 + at.x) * Math.PI * 2;
      const dist = Math.sqrt(seededUnit(i * 57 + at.y)) * radius;
      const scale = 0.5 + seededUnit(i * 91) * 0.8;
      return {
        kind: 'symbol',
        id: newId('symbol-instance'),
        name: symbol.name,
        symbolId: symbol.id,
        x: at.x + Math.cos(angle) * dist - (bounds.width * scale) / 2,
        y: at.y + Math.sin(angle) * dist - (bounds.height * scale) / 2,
        width: bounds.width * scale,
        height: bounds.height * scale,
        rotation: (seededUnit(i * 13) - 0.5) * 40,
        appearance: { items: [], opacity: 1 },
        visible: true,
        locked: false,
      };
    });
    const set: VectorNode = {
      kind: 'group',
      id: newId('symbol-set'),
      name: `${symbol.name} set`,
      symbolSet: true,
      children,
      appearance: { items: [], opacity: 1 },
      visible: true,
      locked: false,
    };
    return { document: { ...doc, nodes: [...doc.nodes, set] }, setId: set.id };
  }
  const mapNode = (node: VectorNode): VectorNode => {
    if (node.kind === 'group') return { ...node, children: node.children.map(mapNode) };
    if (node.kind !== 'symbol') return node;
    const cx = node.x + node.width / 2;
    const cy = node.y + node.height / 2;
    const dist = Math.hypot(cx - at.x, cy - at.y);
    if (dist > radius) return node;
    const falloff = (1 - dist / radius) * intensity;
    switch (tool) {
      case 'shifter': {
        const dir = dist === 0 ? { x: 1, y: 0 } : { x: (cx - at.x) / dist, y: (cy - at.y) / dist };
        return { ...node, x: node.x + dir.x * falloff * 24, y: node.y + dir.y * falloff * 24 };
      }
      case 'scruncher': {
        const dir = dist === 0 ? { x: 0, y: 0 } : { x: (at.x - cx) / dist, y: (at.y - cy) / dist };
        return { ...node, x: node.x + dir.x * falloff * 24, y: node.y + dir.y * falloff * 24 };
      }
      case 'sizer': {
        const scale = 1 + falloff * 0.5;
        return {
          ...node,
          x: cx - (node.width * scale) / 2,
          y: cy - (node.height * scale) / 2,
          width: node.width * scale,
          height: node.height * scale,
        };
      }
      case 'spinner':
        return { ...node, rotation: (node.rotation ?? 0) + falloff * 45 };
      case 'stainer':
        return {
          ...node,
          overrides: { ...node.overrides, fillColor: options.color ?? '#e03131' },
        };
      case 'screener': {
        const opacity = Math.max(0.05, (node.overrides?.opacity ?? 1) - falloff * 0.5);
        return { ...node, overrides: { ...node.overrides, opacity } };
      }
      case 'styler':
        return {
          ...node,
          overrides: {
            ...node.overrides,
            fillColor: options.color ?? '#7048e8',
            opacity: Math.max(0.2, 1 - falloff * 0.4),
          },
          rotation: (node.rotation ?? 0) + falloff * 15,
        };
      default:
        return node;
    }
  };
  return { document: { ...doc, nodes: doc.nodes.map(mapNode) } };
}
