import type { CompositorBuffer } from './compositor-catalogue';
import { makeBuffer } from './make-buffer';

export function mapPixels(
  input: CompositorBuffer,
  fn: (
    r: number,
    g: number,
    b: number,
    a: number,
    x: number,
    y: number,
  ) => [number, number, number, number],
): CompositorBuffer {
  const out = makeBuffer(input.width, input.height);
  for (let y = 0; y < input.height; y++) {
    for (let x = 0; x < input.width; x++) {
      const i = (y * input.width + x) * 4;
      const [r, g, b, a] = fn(
        input.data[i]!,
        input.data[i + 1]!,
        input.data[i + 2]!,
        input.data[i + 3]!,
        x,
        y,
      );
      out.data[i] = r;
      out.data[i + 1] = g;
      out.data[i + 2] = b;
      out.data[i + 3] = a;
    }
  }
  return out;
}
