import type { LayerPair } from './board-canvas';

/** Swap the routing layer pair; active layer becomes the old secondary. */
export function swapLayerPair(pair: LayerPair): LayerPair {
  return { primary: pair.secondary, secondary: pair.primary };
}
