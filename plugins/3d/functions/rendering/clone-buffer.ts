import type { CompositorBuffer } from './compositor-catalogue';

export const cloneBuffer = (buffer: CompositorBuffer): CompositorBuffer => ({
  width: buffer.width,
  height: buffer.height,
  data: new Float32Array(buffer.data),
});
