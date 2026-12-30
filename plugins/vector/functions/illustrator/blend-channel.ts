import type { BlendMode } from './model';

/**
 * Blend-mode colour math (W3C compositing formulas), channels 0..1.
 * Used by transparency flattening previews and verified against the
 * Canvas2D composite operations the fallback renderer uses.
 */
export function blendChannel(mode: BlendMode, backdrop: number, source: number): number {
  switch (mode) {
    case 'darken':
      return Math.min(backdrop, source);
    case 'multiply':
      return backdrop * source;
    case 'color-burn':
      return source === 0 ? 0 : 1 - Math.min(1, (1 - backdrop) / source);
    case 'lighten':
      return Math.max(backdrop, source);
    case 'screen':
      return backdrop + source - backdrop * source;
    case 'color-dodge':
      return source === 1 ? 1 : Math.min(1, backdrop / (1 - source));
    case 'overlay':
      return backdrop <= 0.5 ? 2 * backdrop * source : 1 - 2 * (1 - backdrop) * (1 - source);
    case 'soft-light': {
      if (source <= 0.5) return backdrop - (1 - 2 * source) * backdrop * (1 - backdrop);
      const d =
        backdrop <= 0.25 ? ((16 * backdrop - 12) * backdrop + 4) * backdrop : Math.sqrt(backdrop);
      return backdrop + (2 * source - 1) * (d - backdrop);
    }
    case 'hard-light':
      return source <= 0.5 ? 2 * backdrop * source : 1 - 2 * (1 - backdrop) * (1 - source);
    case 'difference':
      return Math.abs(backdrop - source);
    case 'exclusion':
      return backdrop + source - 2 * backdrop * source;
    default:
      return source;
  }
}
