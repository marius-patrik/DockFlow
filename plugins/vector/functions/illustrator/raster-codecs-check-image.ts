import { MAX_PIXELS, type RasterImage } from './raster-codecs';

export function checkImage(image: RasterImage): void {
  if (!Number.isInteger(image.width) || !Number.isInteger(image.height))
    throw new Error('raster dimensions must be integers');
  if (image.width <= 0 || image.height <= 0) throw new Error('raster dimensions must be positive');
  if (image.width * image.height > MAX_PIXELS)
    throw new Error(`raster ${image.width}x${image.height} exceeds ${MAX_PIXELS} pixel cap`);
  if (image.rgba.length < image.width * image.height * 4)
    throw new Error(
      `RGBA buffer too small: ${image.rgba.length} bytes for ${image.width}x${image.height}`,
    );
}
