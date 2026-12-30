import { nodeBounds, type SymbolDef } from './model';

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
