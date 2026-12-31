import type { PngImage } from './visual-regression';

/** Diff visualisation: changed pixels red over a dimmed current frame. */
export function diffImage(baseline: PngImage, current: PngImage): PngImage {
  const data = new Uint8Array(current.data.length);
  for (let i = 0; i < current.data.length; i += 4) {
    let delta = 0;
    for (let c = 0; c < 4; c++)
      delta = Math.max(delta, Math.abs((baseline.data[i + c] ?? 0) - (current.data[i + c] ?? 0)));
    if (delta > 0) {
      data[i] = 255;
      data[i + 3] = 255;
    } else {
      const grey =
        ((current.data[i] ?? 0) + (current.data[i + 1] ?? 0) + (current.data[i + 2] ?? 0)) / 6;
      data[i] = data[i + 1] = data[i + 2] = grey;
      data[i + 3] = 255;
    }
  }
  return { width: current.width, height: current.height, data };
}
