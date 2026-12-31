import type { PathfinderOptions } from './path-operations';

export const defaultPathfinderOptions = (): PathfinderOptions => ({
  precision: 3,
  removeRedundantPoints: true,
  divideRemoveUnpainted: true,
  outlineRemoveUnpainted: true,
});
