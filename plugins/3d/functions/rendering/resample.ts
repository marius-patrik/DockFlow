import type { CompositorBuffer } from './compositor-catalogue';
import { mapPixels } from './map-pixels';

export function resample(
  input: CompositorBuffer,
  fn: (x: number, y: number) => [number, number],
): CompositorBuffer {
  return mapPixels(input, (_r, _g, _b, _a, x, y) => {
    const [sx, sy] = fn(x, y);
    const px = Math.round(sx);
    const py = Math.round(sy);
    if (px < 0 || py < 0 || px >= input.width || py >= input.height) return [0, 0, 0, 0];
    const i = (py * input.width + px) * 4;
    return [input.data[i]!, input.data[i + 1]!, input.data[i + 2]!, input.data[i + 3]!];
  });
}
