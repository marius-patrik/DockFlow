import { type RasterImage, TGA_FOOTER } from './raster-codecs';
import { checkImage } from './raster-codecs-check-image';

/** Encode TGA type 2 (raw) or type 10 (RLE), top-left origin, 32/24bpp. */
export function encodeTga(
  image: RasterImage,
  options: { alpha?: boolean; rle?: boolean } = {},
): Uint8Array {
  checkImage(image);
  const alpha = options.alpha ?? true;
  const rle = options.rle ?? false;
  const bpp = alpha ? 32 : 24;
  const pixels: number[] = [];
  const pixelAt = (index: number): number[] => {
    const src = index * 4;
    const bgra = [
      image.rgba[src + 2] as number,
      image.rgba[src + 1] as number,
      image.rgba[src] as number,
    ];
    if (alpha) bgra.push(image.rgba[src + 3] as number);
    return bgra;
  };
  const total = image.width * image.height;
  if (!rle) {
    for (let i = 0; i < total; i++) pixels.push(...pixelAt(i));
  } else {
    let i = 0;
    while (i < total) {
      const current = pixelAt(i).join(',');
      let run = 1;
      while (run < 128 && i + run < total && pixelAt(i + run).join(',') === current) run++;
      if (run >= 2) {
        pixels.push(0x80 | (run - 1), ...pixelAt(i));
        i += run;
        continue;
      }
      const start = i;
      i++;
      while (i < total && i - start < 128) {
        const here = pixelAt(i).join(',');
        if (i + 1 < total && pixelAt(i + 1).join(',') === here) break;
        i++;
      }
      pixels.push(i - start - 1);
      for (let j = start; j < i; j++) pixels.push(...pixelAt(j));
    }
  }
  const footer = new TextEncoder().encode(TGA_FOOTER);
  const out = new Uint8Array(18 + pixels.length + 26);
  const view = new DataView(out.buffer);
  out[2] = rle ? 10 : 2;
  view.setUint16(12, image.width, true);
  view.setUint16(14, image.height, true);
  out[16] = bpp;
  out[17] = (alpha ? 8 : 0) | 0x20; // alpha bits + top-left origin
  out.set(pixels, 18);
  out.set(footer, out.length - 18);
  return out;
}
