import type { MagicWandOptions } from './selection';

export const defaultMagicWand = (): MagicWandOptions => ({
  fillColour: true,
  strokeColour: false,
  strokeWeight: false,
  opacity: false,
  blendingMode: false,
  tolerance: 32,
});
