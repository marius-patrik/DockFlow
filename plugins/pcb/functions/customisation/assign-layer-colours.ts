import type { PcbTheme } from './pcb-themes';

/** Assign palette colours to arbitrary layer names, stable by index. */
export function assignLayerColours(layers: string[], theme: PcbTheme): Record<string, string> {
  const fallback = Object.values(theme.board.layers);
  return Object.fromEntries(
    layers.map((layer, index) => [
      layer,
      theme.board.layers[layer] ?? fallback[index % fallback.length]!,
    ]),
  );
}
