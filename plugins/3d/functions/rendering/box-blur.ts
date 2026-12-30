import { cloneBuffer } from './clone-buffer';
import type { CompositorBuffer } from './compositor-catalogue';
import { mapPixels } from './map-pixels';

export function boxBlur(input: CompositorBuffer, radius: number): CompositorBuffer {
  const r = Math.max(0, Math.min(32, Math.round(radius)));
  if (r === 0) return cloneBuffer(input);
  return mapPixels(input, (_r, _g, _b, _a, x, y) => {
    let sr = 0,
      sg = 0,
      sb = 0,
      sa = 0,
      count = 0;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const px = Math.min(input.width - 1, Math.max(0, x + dx));
        const py = Math.min(input.height - 1, Math.max(0, y + dy));
        const i = (py * input.width + px) * 4;
        sr += input.data[i]!;
        sg += input.data[i + 1]!;
        sb += input.data[i + 2]!;
        sa += input.data[i + 3]!;
        count++;
      }
    }
    return [sr / count, sg / count, sb / count, sa / count];
  });
}
