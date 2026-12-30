import type { EditableSymbol } from './symbol-editor-types';

export function symbolBounds(symbol: EditableSymbol): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const pin of symbol.pins) {
    xs.push(pin.x);
    ys.push(pin.y);
  }
  for (const graphic of symbol.graphics) {
    for (const [x, y] of graphic.points) {
      xs.push(x - (graphic.radius ?? 0), x + (graphic.radius ?? 0));
      ys.push(y - (graphic.radius ?? 0), y + (graphic.radius ?? 0));
    }
  }
  if (xs.length === 0) return { minX: -5.08, minY: -5.08, maxX: 5.08, maxY: 5.08 };
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
}
