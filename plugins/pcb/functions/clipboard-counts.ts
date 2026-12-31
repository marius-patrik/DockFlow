import type { ClipboardCounts, SchematicClipboard } from './schematic-clipboard';

export function clipboardCounts(payload: SchematicClipboard): ClipboardCounts {
  const counts = {
    symbols: payload.symbols.length,
    wires: payload.wires.length,
    labels: payload.labels.length,
    junctions: payload.junctions.length,
    noConnects: payload.noConnects.length,
  };
  return { ...counts, total: Object.values(counts).reduce((sum, count) => sum + count, 0) };
}
