import type { ShadowLayer } from './types';

/**
 * Starting layer for the structured shadow editor: a soft drop shadow
 * the user then adjusts. The colour is data the editor writes into the
 * theme value, so it lives with the shadow engine, not shell styling.
 */
export function createDefaultShadowLayer(
  y: number,
  blur: number,
  alphaPercent: number,
): ShadowLayer {
  return { inset: false, x: 0, y, blur, spread: 0, color: `oklch(0 0 0 / ${alphaPercent}%)` };
}
