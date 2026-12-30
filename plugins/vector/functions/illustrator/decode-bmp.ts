import type { RasterImage } from './raster-codecs';
import { checkDecoded } from './raster-codecs-check-decoded';

/** Decode uncompressed 24/32bpp BMP (bottom-up or top-down). */
export function decodeBmp(bytes: Uint8Array): RasterImage {
  if (bytes.length < 54 || bytes[0] !== 0x42 || bytes[1] !== 0x4d)
    throw new Error('not a BMP file (missing BM signature)');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offset = view.getUint32(10, true);
  const headerSize = view.getUint32(14, true);
  if (headerSize < 40) throw new Error(`unsupported BMP header size ${headerSize}`);
  const width = view.getInt32(18, true);
  const rawHeight = view.getInt32(22, true);
  const height = Math.abs(rawHeight);
  const bpp = view.getUint16(28, true);
  const compression = view.getUint32(30, true);
  if (bpp !== 24 && bpp !== 32) throw new Error(`unsupported BMP bit depth ${bpp} (use 24 or 32)`);
  if (compression !== 0)
    throw new Error(`unsupported BMP compression ${compression} (BI_RGB only)`);
  checkDecoded(width, height);
  const rowBytes = Math.ceil((width * bpp) / 32) * 4;
  if (offset + rowBytes * height > bytes.length) throw new Error('truncated BMP pixel data');
  const rgba = new Uint8Array(width * height * 4);
  const bytesPerPixel = bpp / 8;
  for (let y = 0; y < height; y++) {
    const srcY = rawHeight > 0 ? height - 1 - y : y;
    const srcRow = offset + srcY * rowBytes;
    const dstRow = y * width * 4;
    for (let x = 0; x < width; x++) {
      const src = srcRow + x * bytesPerPixel;
      const dst = dstRow + x * 4;
      rgba[dst] = bytes[src + 2] as number;
      rgba[dst + 1] = bytes[src + 1] as number;
      rgba[dst + 2] = bytes[src] as number;
      rgba[dst + 3] = bpp === 32 ? (bytes[src + 3] as number) : 255;
    }
  }
  return { width, height, rgba };
}
