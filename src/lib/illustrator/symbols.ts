import { seededUnit } from './brushes';
import {
  defaultAppearance,
  newId,
  nodeBounds,
  type SymbolDef,
  type SymbolNode,
  type VectorDocument,
  type VectorNode,
} from './model';

/**
 * Symbols (parity §12): definitions live in the document, instances are
 * nodes referencing them. Editing a definition updates every instance;
 * dynamic instances carry colour/opacity overrides that stay linked.
 */

export function symbolBounds(symbol: SymbolDef): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const boxes = symbol.nodes.map((node) => nodeBounds(node));
  if (boxes.length === 0) return { x: 0, y: 0, width: 100, height: 100 };
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return {
    x,
    y,
    width: Math.max(...boxes.map((b) => b.x + b.width)) - x || 1,
    height: Math.max(...boxes.map((b) => b.y + b.height)) - y || 1,
  };
}

const cloneNodeWithNewIds = (node: VectorNode): VectorNode => {
  const copy = structuredClone(node);
  const reid = (n: VectorNode) => {
    n.id = newId(n.kind);
    if (n.kind === 'group') {
      n.children.forEach(reid);
      n.opacityMask?.nodes.forEach(reid);
    }
  };
  reid(copy);
  return copy;
};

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

export function symbolInstanceCount(doc: VectorDocument, symbolId: string): number {
  let count = 0;
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'symbol' && node.symbolId === symbolId) count++;
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  return count;
}

export function deleteUnusedSymbols(doc: VectorDocument): VectorDocument {
  return {
    ...doc,
    symbols: doc.symbols.filter((s) => symbolInstanceCount(doc, s.id) > 0),
  };
}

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

/**
 * Break link to symbol: instance expands to a group of the definition's
 * artwork transformed into the instance box (see evaluate for mapping).
 */
export function breakSymbolLink(
  doc: VectorDocument,
  ids: string[],
  expand: (doc: VectorDocument, instance: SymbolNode) => VectorNode[],
): VectorDocument {
  const mapNode = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group') {
      return [{ ...node, children: node.children.flatMap(mapNode) }];
    }
    if (node.kind === 'symbol' && ids.includes(node.id)) {
      return [
        {
          kind: 'group',
          id: newId('group'),
          name: node.name,
          children: expand(doc, node).map(cloneNodeWithNewIds),
          appearance: node.appearance.items.length ? node.appearance : defaultAppearance(),
          visible: node.visible,
          locked: node.locked,
        },
      ];
    }
    return [node];
  };
  return { ...doc, nodes: doc.nodes.flatMap(mapNode) };
}

export type SymbolismTool =
  'sprayer' | 'shifter' | 'scruncher' | 'sizer' | 'spinner' | 'stainer' | 'screener' | 'styler';

export interface SymbolismOptions {
  diameter: number;
  intensity: number; // percent
  density: number; // percent (sprayer)
  symbolId?: string | undefined;
  color?: string | undefined;
}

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
