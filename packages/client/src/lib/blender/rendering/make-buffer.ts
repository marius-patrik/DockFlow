import type { CompositorBuffer } from './compositor-catalogue';

export const makeBuffer = (width: number, height: number, fill = 0): CompositorBuffer => ({
  width,
  height,
  data: new Float32Array(width * height * 4).fill(fill),
});
