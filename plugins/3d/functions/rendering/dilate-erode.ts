import { cloneBuffer } from './clone-buffer';
import type { CompositorBuffer } from './compositor-catalogue';
import { mapPixels } from './map-pixels';

export function dilateErode(input: CompositorBuffer, distance: number): CompositorBuffer {
  const r = Math.max(0, Math.min(16, Math.round(Math.abs(distance))));
  if (r === 0) return cloneBuffer(input);
  const dilate = distance > 0;
  return mapPixels(input, (_r, _g, _b, _a, x, y) => {
    let best = dilate ? -Infinity : Infinity;
    let pixel: [number, number, number, number] = [0, 0, 0, 0];
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const px = Math.min(input.width - 1, Math.max(0, x + dx));
        const py = Math.min(input.height - 1, Math.max(0, y + dy));
        const i = (py * input.width + px) * 4;
        const alpha = input.data[i + 3]!;
        if (dilate ? alpha > best : alpha < best) {
          best = alpha;
          pixel = [input.data[i]!, input.data[i + 1]!, input.data[i + 2]!, alpha];
        }
      }
    }
    return pixel;
  });
}
