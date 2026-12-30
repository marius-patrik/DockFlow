/** Parity §26 raster codecs sharp cannot write: BMP and TGA.
 * Pure RGBA encode/decode (no node imports) so the server raster export
 * and unit tests share one implementation. Decoders are junk-tolerant
 * about trailing bytes and fail closed with named errors on truncated
 * or unsupported files — never a silent partial image. */

export interface RasterImage {
  width: number;
  height: number;
  /** Row-major RGBA, top row first, width*height*4 bytes. */
  rgba: Uint8Array;
}

const MAX_PIXELS = 100_000_000;

function checkImage(image: RasterImage): void {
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

function checkDecoded(width: number, height: number): void {
  if (width <= 0 || height <= 0) throw new Error(`invalid raster dimensions ${width}x${height}`);
  if (width * height > MAX_PIXELS)
    throw new Error(`raster ${width}x${height} exceeds ${MAX_PIXELS} pixel cap`);
}

/* ---------------- BMP (BITMAPINFOHEADER, uncompressed) ---------------- */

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

/* ---------------- TGA (true-colour, optional RLE) ---------------- */

const TGA_FOOTER = 'TRUEVISION-XFILE.\0';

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
