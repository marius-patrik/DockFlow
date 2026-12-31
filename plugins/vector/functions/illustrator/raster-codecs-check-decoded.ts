import { MAX_PIXELS } from './raster-codecs';

export function checkDecoded(width: number, height: number): void {
  if (width <= 0 || height <= 0) throw new Error(`invalid raster dimensions ${width}x${height}`);
  if (width * height > MAX_PIXELS)
    throw new Error(`raster ${width}x${height} exceeds ${MAX_PIXELS} pixel cap`);
}
