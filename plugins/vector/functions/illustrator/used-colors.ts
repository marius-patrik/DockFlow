import type { Swatch, VectorDocument, VectorNode } from './model';
import { paintBaseColor } from './paint-base-color';

function stopColor(
  stop: { color: string; swatchId?: string | undefined },
  swatches: Swatch[],
): string {
  const swatch = stop.swatchId ? swatches.find((s) => s.id === stop.swatchId) : undefined;
  return swatch?.global ? swatch.color : stop.color;
}

export function usedColors(doc: VectorDocument): string[] {
  const seen = new Set<string>();
  const add = (color: string | null | undefined) => {
    if (color) seen.add(color.toLowerCase());
  };
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'group') {
        walk(node.children);
        if (node.opacityMask) walk(node.opacityMask.nodes);
      }
      for (const item of node.appearance.items) {
        const paint = item.paint;
        if (paint.type === 'solid') add(paintBaseColor(paint, doc.swatches));
        else if (paint.type === 'gradient')
          paint.stops.forEach((stop) => {
            add(stopColor(stop, doc.swatches));
          });
        else if (paint.type === 'pattern') {
          add(paint.foreground);
          add(paint.background);
        }
      }
    }
  };
  walk(doc.nodes);
  for (const symbol of doc.symbols) walk(symbol.nodes);
  return [...seen];
}
