import type { BrushTexture } from './sculpt-texture';

export function defaultBrushTexture(): BrushTexture {
  return {
    kind: 'none',
    mapping: 'tiled',
    scale: 4,
    rotation: 0,
    offset: [0, 0],
    strength: 1,
    invert: false,
  };
}
