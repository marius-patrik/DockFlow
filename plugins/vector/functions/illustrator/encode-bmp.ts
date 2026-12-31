import type { RasterImage } from './raster-codecs';
import { checkImage } from './raster-codecs-check-image';

/** Encode BMP: 32bpp BGRA with alpha, or 24bpp BGR when alpha is false. */
export function encodeBmp(image: RasterImage, options: { alpha?: boolean } = {}): Uint8Array {
  checkImage(image);
  const alpha = options.alpha ?? true;
  const bpp = alpha ? 32 : 24;
  const rowBytes = Math.ceil((image.width * bpp) / 32) * 4;
  const pixelBytes = rowBytes * image.height;
  const offset = 14 + 40;
  const out = new Uint8Array(offset + pixelBytes);
  const view = new DataView(out.buffer);
  out[0] = 0x42; // B
  out[1] = 0x4d; // M
  view.setUint32(2, out.length, true);
  view.setUint32(10, offset, true);
  view.setUint32(14, 40, true); // BITMAPINFOHEADER
  view.setInt32(18, image.width, true);
  view.setInt32(22, image.height, true); // positive: bottom-up rows
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, bpp, true);
  view.setUint32(30, 0, true); // BI_RGB
  view.setUint32(34, pixelBytes, true);
  view.setInt32(38, 2835, true); // ~72 dpi, px/m
  view.setInt32(42, 2835, true);
  const bytesPerPixel = bpp / 8;
  for (let y = 0; y < image.height; y++) {
    const srcRow = (image.height - 1 - y) * image.width * 4;
    const dstRow = offset + y * rowBytes;
    for (let x = 0; x < image.width; x++) {
      const src = srcRow + x * 4;
      const dst = dstRow + x * bytesPerPixel;
      out[dst] = image.rgba[src + 2] as number;
      out[dst + 1] = image.rgba[src + 1] as number;
      out[dst + 2] = image.rgba[src] as number;
      if (alpha) out[dst + 3] = image.rgba[src + 3] as number;
    }
  }
  return out;
}
