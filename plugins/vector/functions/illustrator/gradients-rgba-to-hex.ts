import type { Rgba01 } from './gradients';
import { clamp01 } from './gradients-clamp01';

export const rgbaToHex = (c: Rgba01): string =>
  `#${[c.r, c.g, c.b]
    .map((v) =>
      Math.round(clamp01(v) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
