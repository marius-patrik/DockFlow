import type { RasterImage } from './raster-codecs';
import { checkDecoded } from './raster-codecs-check-decoded';

function tgaRawToRgba(
  raw: Uint8Array,
  width: number,
  height: number,
  bpp: number,
  descriptor: number,
  greyscale: boolean,
): Uint8Array {
  const bytesPerPixel = bpp / 8;
  const topOrigin = (descriptor & 0x20) !== 0;
  const rightOrigin = (descriptor & 0x10) !== 0;
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const srcY = topOrigin ? y : height - 1 - y;
    for (let x = 0; x < width; x++) {
      const srcX = rightOrigin ? width - 1 - x : x;
      const src = (srcY * width + srcX) * bytesPerPixel;
      const dst = (y * width + x) * 4;
      if (greyscale) {
        const grey = raw[src] as number;
        rgba[dst] = grey;
        rgba[dst + 1] = grey;
        rgba[dst + 2] = grey;
        rgba[dst + 3] = 255;
      } else {
        rgba[dst] = raw[src + 2] as number;
        rgba[dst + 1] = raw[src + 1] as number;
        rgba[dst + 2] = raw[src] as number;
        rgba[dst + 3] = bpp === 32 ? (raw[src + 3] as number) : 255;
      }
    }
  }
  return rgba;
}

/** Decode TGA type 2/3/10/11 at 24/32bpp (8bpp greyscale for type 3/11). */
export function decodeTga(bytes: Uint8Array): RasterImage {
  if (bytes.length < 18) throw new Error('truncated TGA header');
  const idLength = bytes[0] as number;
  const colourMapType = bytes[1] as number;
  const imageType = bytes[2] as number;
  if (colourMapType !== 0) throw new Error('colour-mapped TGA is not supported');
  if (![2, 3, 10, 11].includes(imageType))
    throw new Error(`unsupported TGA image type ${imageType} (use 2, 3, 10 or 11)`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint16(12, true);
  const height = view.getUint16(14, true);
  const bpp = bytes[16] as number;
  const descriptor = bytes[17] as number;
  const greyscale = imageType === 3 || imageType === 11;
  if (greyscale ? bpp !== 8 : bpp !== 24 && bpp !== 32)
    throw new Error(`unsupported TGA bit depth ${bpp} for image type ${imageType}`);
  checkDecoded(width, height);
  const bytesPerPixel = bpp / 8;
  const total = width * height;
  const raw = new Uint8Array(total * bytesPerPixel);
  let pos = 18 + idLength;
  const readPixel = (dst: number) => {
    if (pos + bytesPerPixel > bytes.length) throw new Error('truncated TGA pixel data');
    raw.set(bytes.subarray(pos, pos + bytesPerPixel), dst);
    pos += bytesPerPixel;
  };
  if (imageType === 10 || imageType === 11) {
    let filled = 0;
    while (filled < total) {
      if (pos >= bytes.length) throw new Error('truncated TGA RLE data');
      const packet = bytes[pos++] as number;
      const count = (packet & 0x7f) + 1;
      if (filled + count > total) throw new Error('TGA RLE packet overruns image');
      if (packet & 0x80) {
        const start = filled * bytesPerPixel;
        readPixel(start);
        for (let i = 1; i < count; i++)
          raw.copyWithin(start + i * bytesPerPixel, start, start + bytesPerPixel);
        filled += count;
      } else {
        for (let i = 0; i < count; i++) readPixel((filled + i) * bytesPerPixel);
        filled += count;
      }
    }
  } else {
    for (let i = 0; i < total; i++) readPixel(i * bytesPerPixel);
  }
  const rgba = tgaRawToRgba(raw, width, height, bpp, descriptor, greyscale);
  return { width, height, rgba };
}
