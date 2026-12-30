import { clamp, type PaintBlendMode } from './paint-types';

/** Blend one channel: result of applying `source` over `base` with
 * the blend mode, mixed by alpha. Weight paint uses the same maths
 * on its single channel. */
export function blendChannel(
  base: number,
  source: number,
  mode: PaintBlendMode,
  alpha: number,
): number {
  let blended: number;
  switch (mode) {
    case 'add':
      blended = base + source;
      break;
    case 'subtract':
      blended = base - source;
      break;
    case 'multiply':
      blended = base * source;
      break;
    case 'screen':
      blended = 1 - (1 - base) * (1 - source);
      break;
    case 'darken':
      blended = Math.min(base, source);
      break;
    case 'lighten':
      blended = Math.max(base, source);
      break;
    case 'difference':
      blended = Math.abs(base - source);
      break;
    default:
      blended = source;
  }
  return clamp(base + (clamp(blended, 0, 1) - base) * clamp(alpha, 0, 1), 0, 1);
}
