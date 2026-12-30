import { MAX_SCALE, MIN_SCALE } from './schematic-view';

export const clampScale = (scale: number) =>
  Math.max(MIN_SCALE, Math.min(MAX_SCALE, Number.isFinite(scale) ? scale : 4));
