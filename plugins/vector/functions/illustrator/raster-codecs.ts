/** Parity §26 raster codecs sharp cannot write: BMP, TGA and layered PSD.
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

/* ---------------- PSD (8BPS v1, 8-bit RGB, PackBits RLE) ----------------
 * Layered write (§26 "write layers"): full-canvas RGBA layers with name
 * (Pascal + luni unicode), opacity and visibility, plus the merged
 * composite. Named losses: blend modes write as normal (pixels already
 * carry the rendered result in the composite), no CMYK/16-bit/PSB, no
 * layer masks/effects/text layers — artwork is rasterised per layer.
 * Decode reads the same subset (raw or RLE channels, layer bounds may
 * be smaller than the canvas) and refuses the rest by name. */

export interface PsdLayer {
  name: string;
  /** Full-canvas on write; layer-bounds-sized on decode. */
  image: RasterImage;
  /** 0..1, default 1. */
  opacity?: number;
  visible?: boolean;
  /** Decode only: bounds origin within the canvas. */
  left?: number;
  top?: number;
}

export interface PsdDocument {
  width: number;
  height: number;
  composite: RasterImage;
  /** Topmost layer first (panel order). */
  layers: PsdLayer[];
}

/** PackBits-encode one channel row. */
function packBitsRow(row: Uint8Array): Uint8Array {
  const out: number[] = [];
  let i = 0;
  while (i < row.length) {
    let run = 1;
    while (run < 128 && i + run < row.length && row[i + run] === row[i]) run++;
    if (run >= 3) {
      out.push(257 - run, row[i] as number);
      i += run;
      continue;
    }
    const start = i;
    i += run;
    while (i < row.length && i - start < 128) {
      let next = 1;
      while (next < 3 && i + next < row.length && row[i + next] === row[i]) next++;
      if (next >= 3) break;
      i++;
    }
    out.push(i - start - 1);
    for (let j = start; j < i; j++) out.push(row[j] as number);
  }
  return new Uint8Array(out);
}

function channelRows(image: RasterImage, channel: number): Uint8Array[] {
  const rows: Uint8Array[] = [];
  for (let y = 0; y < image.height; y++) {
    const row = new Uint8Array(image.width);
    for (let x = 0; x < image.width; x++)
      row[x] = image.rgba[(y * image.width + x) * 4 + channel] as number;
    rows.push(packBitsRow(row));
  }
  return rows;
}

/** One layer channel block: compression u16, row counts, packed rows. */
function encodeChannel(image: RasterImage, channel: number): Uint8Array {
  const rows = channelRows(image, channel);
  const body = rows.reduce((sum, row) => sum + row.length, 0);
  const out = new Uint8Array(2 + rows.length * 2 + body);
  const view = new DataView(out.buffer);
  view.setUint16(0, 1); // RLE
  let pos = 2;
  for (const row of rows) {
    view.setUint16(pos, row.length);
    pos += 2;
  }
  for (const row of rows) {
    out.set(row, pos);
    pos += row.length;
  }
  return out;
}

class ByteWriter {
  parts: Uint8Array[] = [];
  length = 0;
  push(bytes: Uint8Array): void {
    this.parts.push(bytes);
    this.length += bytes.length;
  }
  u8(value: number): void {
    this.push(new Uint8Array([value & 0xff]));
  }
  u16(value: number): void {
    const bytes = new Uint8Array(2);
    new DataView(bytes.buffer).setUint16(0, value);
    this.push(bytes);
  }
  i16(value: number): void {
    const bytes = new Uint8Array(2);
    new DataView(bytes.buffer).setInt16(0, value);
    this.push(bytes);
  }
  u32(value: number): void {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setUint32(0, value);
    this.push(bytes);
  }
  i32(value: number): void {
    const bytes = new Uint8Array(4);
    new DataView(bytes.buffer).setInt32(0, value);
    this.push(bytes);
  }
  ascii(text: string): void {
    this.push(new TextEncoder().encode(text));
  }
  padEven(): void {
    if (this.length % 2) this.u8(0);
  }
  bytes(): Uint8Array {
    const out = new Uint8Array(this.length);
    let pos = 0;
    for (const part of this.parts) {
      out.set(part, pos);
      pos += part.length;
    }
    return out;
  }
}

function psdLayerRecord(
  layer: PsdLayer,
  width: number,
  height: number,
  alpha: boolean,
): Uint8Array {
  const channels: [number, number][] = alpha
    ? [
        [-1, 3],
        [0, 0],
        [1, 1],
        [2, 2],
      ]
    : [
        [0, 0],
        [1, 1],
        [2, 2],
      ];
  const encoded = channels.map(([id, channel]) => ({
    id,
    data: encodeChannel(layer.image, channel),
  }));
  const writer = new ByteWriter();
  writer.i32(0); // top
  writer.i32(0); // left
  writer.i32(height); // bottom
  writer.i32(width); // right
  writer.u16(encoded.length);
  for (const channel of encoded) {
    writer.i16(channel.id);
    writer.u32(channel.data.length);
  }
  writer.ascii('8BIM');
  writer.ascii('norm');
  writer.u8(Math.round(Math.min(1, Math.max(0, layer.opacity ?? 1)) * 255));
  writer.u8(0); // clipping
  writer.u8(0x08 | (layer.visible === false ? 0x02 : 0)); // bit1 set = hidden
  writer.u8(0); // filler
  const extra = new ByteWriter();
  extra.u32(0); // layer mask data
  extra.u32(0); // blending ranges
  const pascal = [...layer.name].map((ch) => {
    const code = ch.codePointAt(0) as number;
    return code < 256 ? code : 0x3f;
  });
  const nameField = new Uint8Array(Math.ceil((pascal.length + 1) / 4) * 4);
  nameField[0] = Math.min(pascal.length, 255);
  nameField.set(pascal.slice(0, 255), 1);
  extra.push(nameField);
  extra.ascii('8BIM');
  extra.ascii('luni');
  extra.u32(4 + layer.name.length * 2 + 2);
  extra.u32(layer.name.length);
  for (let i = 0; i < layer.name.length; i++) extra.u16(layer.name.charCodeAt(i));
  extra.u16(0);
  writer.u32(extra.length);
  writer.push(extra.bytes());
  return writer.bytes();
}

/** Encode layered PSD; layers topmost-first, each full-canvas. */
export function encodePsd(
  composite: RasterImage,
  options: { layers?: PsdLayer[]; alpha?: boolean } = {},
): Uint8Array {
  checkImage(composite);
  const alpha = options.alpha ?? true;
  const layers = options.layers?.length
    ? options.layers
    : [{ name: 'Background', image: composite }];
  for (const layer of layers) {
    checkImage(layer.image);
    if (layer.image.width !== composite.width || layer.image.height !== composite.height)
      throw new Error(
        `PSD layer "${layer.name}" is ${layer.image.width}x${layer.image.height}, canvas is ${composite.width}x${composite.height} (full-canvas layers only)`,
      );
  }
  const channelIds = alpha ? [0, 1, 2, 3] : [0, 1, 2];
  const writer = new ByteWriter();
  writer.ascii('8BPS');
  writer.u16(1);
  writer.push(new Uint8Array(6));
  writer.u16(channelIds.length);
  writer.u32(composite.height);
  writer.u32(composite.width);
  writer.u16(8); // depth
  writer.u16(3); // RGB
  writer.u32(0); // colour mode data
  writer.u32(0); // image resources
  const layerInfo = new ByteWriter();
  layerInfo.i16(layers.length);
  const records = layers.map((layer) =>
    psdLayerRecord(layer, composite.width, composite.height, alpha),
  );
  for (const record of records) layerInfo.push(record);
  for (const layer of layers)
    for (const channel of alpha ? [3, 0, 1, 2] : [0, 1, 2])
      layerInfo.push(encodeChannel(layer.image, channel));
  layerInfo.padEven();
  writer.u32(4 + layerInfo.length + 4);
  writer.u32(layerInfo.length);
  writer.push(layerInfo.bytes());
  writer.u32(0); // global layer mask info
  // Merged composite: compression, row counts for every channel, then data.
  const compositeRows = channelIds.map((channel) => channelRows(composite, channel));
  writer.u16(1);
  for (const rows of compositeRows) for (const row of rows) writer.u16(row.length);
  for (const rows of compositeRows) for (const row of rows) writer.push(row);
  return writer.bytes();
}

class ByteReader {
  pos = 0;
  constructor(readonly bytes: Uint8Array) {}
  need(count: number, what: string): void {
    if (this.pos + count > this.bytes.length) throw new Error(`truncated PSD ${what}`);
  }
  u8(): number {
    this.need(1, 'data');
    return this.bytes[this.pos++] as number;
  }
  u16(): number {
    this.need(2, 'data');
    const value = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.pos, 2).getUint16(0);
    this.pos += 2;
    return value;
  }
  i16(): number {
    this.need(2, 'data');
    const value = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.pos, 2).getInt16(0);
    this.pos += 2;
    return value;
  }
  u32(): number {
    this.need(4, 'data');
    const value = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.pos, 4).getUint32(0);
    this.pos += 4;
    return value;
  }
  i32(): number {
    this.need(4, 'data');
    const value = new DataView(this.bytes.buffer, this.bytes.byteOffset + this.pos, 4).getInt32(0);
    this.pos += 4;
    return value;
  }
  ascii(count: number): string {
    this.need(count, 'data');
    const text = new TextDecoder('latin1').decode(this.bytes.subarray(this.pos, this.pos + count));
    this.pos += count;
    return text;
  }
  skip(count: number, what: string): void {
    this.need(count, what);
    this.pos += count;
  }
}

function unpackBitsRow(reader: ByteReader, width: number, byteCount: number): Uint8Array {
  const end = reader.pos + byteCount;
  const row = new Uint8Array(width);
  let filled = 0;
  while (reader.pos < end) {
    const header = reader.u8();
    if (header < 128) {
      const count = header + 1;
      if (filled + count > width) throw new Error('PSD RLE row overruns width');
      reader.need(count, 'RLE row');
      row.set(reader.bytes.subarray(reader.pos, reader.pos + count), filled);
      reader.pos += count;
      filled += count;
    } else if (header > 128) {
      const count = 257 - header;
      if (filled + count > width) throw new Error('PSD RLE row overruns width');
      row.fill(reader.u8(), filled, filled + count);
      filled += count;
    }
    // header 128 is a no-op in PackBits.
  }
  if (filled !== width) throw new Error(`PSD RLE row decoded ${filled} of ${width} pixels`);
  return row;
}

/** Decode one channel block (raw or RLE) into width*height bytes. */
function decodeChannel(reader: ByteReader, width: number, height: number): Uint8Array {
  const compression = reader.u16();
  const out = new Uint8Array(width * height);
  if (compression === 0) {
    reader.need(out.length, 'channel data');
    out.set(reader.bytes.subarray(reader.pos, reader.pos + out.length));
    reader.pos += out.length;
    return out;
  }
  if (compression !== 1)
    throw new Error(`unsupported PSD channel compression ${compression} (raw/RLE only, no ZIP)`);
  const rowCounts = Array.from({ length: height }, () => reader.u16());
  for (let y = 0; y < height; y++)
    out.set(unpackBitsRow(reader, width, rowCounts[y] as number), y * width);
  return out;
}

function planesToRgba(planes: Map<number, Uint8Array>, width: number, height: number): Uint8Array {
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = planes.get(0)?.[i] ?? 0;
    rgba[i * 4 + 1] = planes.get(1)?.[i] ?? 0;
    rgba[i * 4 + 2] = planes.get(2)?.[i] ?? 0;
    rgba[i * 4 + 3] = planes.get(-1)?.[i] ?? 255;
  }
  return rgba;
}

/** Decode 8-bit RGB PSD (raw/RLE); other modes/depths refuse by name. */
export function decodePsd(bytes: Uint8Array): PsdDocument {
  const reader = new ByteReader(bytes);
  if (bytes.length < 26 || reader.ascii(4) !== '8BPS')
    throw new Error('not a PSD file (missing 8BPS signature)');
  const version = reader.u16();
  if (version !== 1)
    throw new Error(`unsupported PSD version ${version} (PSB/large-document not supported)`);
  reader.skip(6, 'header');
  const channels = reader.u16();
  const height = reader.u32();
  const width = reader.u32();
  const depth = reader.u16();
  const colorMode = reader.u16();
  if (depth !== 8) throw new Error(`unsupported PSD depth ${depth} (8-bit only)`);
  if (colorMode !== 3) throw new Error(`unsupported PSD colour mode ${colorMode} (RGB only)`);
  if (channels < 3 || channels > 4)
    throw new Error(`unsupported PSD channel count ${channels} (RGB or RGBA only)`);
  checkDecoded(width, height);
  reader.skip(reader.u32(), 'colour mode data');
  reader.skip(reader.u32(), 'image resources');
  const layerMaskLength = reader.u32();
  const layerMaskEnd = reader.pos + layerMaskLength;
  const layers: PsdLayer[] = [];
  if (layerMaskLength > 0) {
    const layerInfoLength = reader.u32();
    const layerInfoEnd = reader.pos + layerInfoLength;
    const count = Math.abs(reader.i16());
    interface Record {
      top: number;
      left: number;
      bottom: number;
      right: number;
      channelLengths: [number, number][];
      opacity: number;
      visible: boolean;
      name: string;
    }
    const records: Record[] = [];
    for (let i = 0; i < count; i++) {
      const top = reader.i32();
      const left = reader.i32();
      const bottom = reader.i32();
      const right = reader.i32();
      const channelCount = reader.u16();
      const channelLengths: [number, number][] = [];
      for (let c = 0; c < channelCount; c++) channelLengths.push([reader.i16(), reader.u32()]);
      reader.skip(4, 'blend signature'); // 8BIM
      reader.skip(4, 'blend key');
      const opacity = reader.u8();
      reader.u8(); // clipping
      const flags = reader.u8();
      reader.u8(); // filler
      const extraLength = reader.u32();
      const extraEnd = reader.pos + extraLength;
      reader.skip(reader.u32(), 'layer mask data');
      reader.skip(reader.u32(), 'blending ranges');
      const nameLength = reader.u8();
      let name = reader.ascii(nameLength);
      reader.skip(Math.ceil((nameLength + 1) / 4) * 4 - nameLength - 1, 'layer name padding');
      while (reader.pos + 12 <= extraEnd) {
        const signature = reader.ascii(4);
        const key = reader.ascii(4);
        const length = reader.u32();
        const blockEnd = reader.pos + length + (length % 2);
        if ((signature === '8BIM' || signature === '8B64') && key === 'luni') {
          const chars = reader.u32();
          let unicode = '';
          for (let c = 0; c < chars; c++) unicode += String.fromCharCode(reader.u16());
          if (unicode) name = unicode;
        }
        reader.pos = Math.min(blockEnd, extraEnd);
      }
      reader.pos = extraEnd;
      records.push({
        top,
        left,
        bottom,
        right,
        channelLengths,
        opacity,
        visible: !(flags & 0x02),
        name,
      });
    }
    for (const record of records) {
      const layerWidth = Math.max(0, record.right - record.left);
      const layerHeight = Math.max(0, record.bottom - record.top);
      const planes = new Map<number, Uint8Array>();
      for (const [id, length] of record.channelLengths) {
        const channelStart = reader.pos;
        if (id >= -1 && id <= 2 && layerWidth > 0 && layerHeight > 0)
          planes.set(id, decodeChannel(reader, layerWidth, layerHeight));
        reader.pos = channelStart + length;
      }
      layers.push({
        name: record.name,
        image: {
          width: layerWidth,
          height: layerHeight,
          rgba: planesToRgba(planes, layerWidth, layerHeight),
        },
        opacity: record.opacity / 255,
        visible: record.visible,
        left: record.left,
        top: record.top,
      });
    }
    reader.pos = layerInfoEnd;
  }
  reader.pos = layerMaskEnd;
  const compression = reader.u16();
  const planes = new Map<number, Uint8Array>();
  const ids = channels === 4 ? [0, 1, 2, -1] : [0, 1, 2];
  if (compression === 0) {
    for (const id of ids) {
      const plane = new Uint8Array(width * height);
      reader.need(plane.length, 'composite data');
      plane.set(reader.bytes.subarray(reader.pos, reader.pos + plane.length));
      reader.pos += plane.length;
      planes.set(id, plane);
    }
  } else if (compression === 1) {
    const rowCounts = ids.map(() => Array.from({ length: height }, () => reader.u16()));
    ids.forEach((id, channelIndex) => {
      const plane = new Uint8Array(width * height);
      for (let y = 0; y < height; y++)
        plane.set(unpackBitsRow(reader, width, rowCounts[channelIndex]?.[y] as number), y * width);
      planes.set(id, plane);
    });
  } else {
    throw new Error(`unsupported PSD composite compression ${compression} (raw/RLE only, no ZIP)`);
  }
  return {
    width,
    height,
    composite: { width, height, rgba: planesToRgba(planes, width, height) },
    layers,
  };
}
