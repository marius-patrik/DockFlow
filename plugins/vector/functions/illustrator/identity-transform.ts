import type { TransformSpec } from './selection-transform';

export const identityTransform = (): TransformSpec => ({
  dx: 0,
  dy: 0,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  shear: 0,
  copy: false,
});
