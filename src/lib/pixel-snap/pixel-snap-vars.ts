import { hairlineWidth } from './hairline-width';

/**
 * CSS variables publishing the current display's pixel grid:
 * `--df-hairline` is one device pixel in CSS pixels and
 * `--df-device-pixel-ratio` the ratio it was derived from, so any
 * surface can size hairlines/seams to the physical grid
 * (UX §6 pixel-snapping, TODO row 41).
 */
export function pixelSnapVars(devicePixelRatio: number): Record<string, string> {
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return {
    '--df-hairline': `${hairlineWidth(ratio)}px`,
    '--df-device-pixel-ratio': `${ratio}`,
  };
}
