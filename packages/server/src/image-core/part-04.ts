import sharp from 'sharp';
import {
  encodeDepth16,
  encodedToolPixels,
  loadLayerPixels,
  masterFields,
  masterPixels,
  resampleFloatRgba,
} from '../image-depth';
import { type ExrCompression, encodeExrRgba, encodeRadianceHdr } from '../image-exr-hdr';
import { floatTiff } from '../image-hdr';
import type { ImageDocument, ImageLayer } from './part-01';
import { newId } from './part-01';
import type { Rgb } from './part-03';
import { compositeFloatLayers, exportPng, pngOf, rawOf, selectionAlpha } from './part-03';

export async function sampleColor(
  doc: ImageDocument,
  x: number,
  y: number,
  size: number,
  layerId?: string,
): Promise<Rgb & { a: number; hex: string }> {
  const sampledLayer = layerId ? doc.layers.find((l) => l.id === layerId) : undefined;
  const master = sampledLayer ? masterPixels(sampledLayer) : null;
  const source = layerId
    ? Buffer.from(sampledLayer?.pngBase64 ?? '', 'base64')
    : await exportPng(doc);
  const raw = await sharp(source).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  // A master layer samples in encoded float (averaged before the
  // 8-bit clamp), so HDR neighbourhoods read their true mean.
  const data = master ? encodedToolPixels(master.rgba) : raw.data;
  const info = master ? { width: master.width, height: master.height } : raw.info;
  const half = Math.floor(size / 2);
  let r = 0,
    g = 0,
    b = 0,
    a = 0,
    n = 0;
  for (
    let yy = Math.max(0, Math.round(y) - half);
    yy <= Math.min(info.height - 1, Math.round(y) + half);
    yy++
  )
    for (
      let xx = Math.max(0, Math.round(x) - half);
      xx <= Math.min(info.width - 1, Math.round(x) + half);
      xx++
    ) {
      const i = (yy * info.width + xx) * 4;
      r += data[i]!;
      g += data[i + 1]!;
      b += data[i + 2]!;
      a += data[i + 3]!;
      n++;
    }
  const avg = (v: number) => (n ? Math.max(0, Math.min(255, Math.round(v / n))) : 0);
  const out = { r: avg(r), g: avg(g), b: avg(b), a: avg(a) };
  return {
    ...out,
    hex: `#${[out.r, out.g, out.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`,
  };
}

export async function addLayerMask(
  layer: ImageLayer,
  doc: ImageDocument,
  mode: 'reveal' | 'hide' | 'selection',
): Promise<ImageLayer> {
  const data = Buffer.alloc(doc.width * doc.height * 4);
  for (let y = 0; y < doc.height; y++)
    for (let x = 0; x < doc.width; x++) {
      const i = (y * doc.width + x) * 4;
      const v =
        mode === 'reveal'
          ? 255
          : mode === 'hide'
            ? 0
            : Math.round(selectionAlpha(doc.selection, x, y) * 255);
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
  return { ...layer, maskEnabled: true, maskPngBase64: await pngOf(data, doc.width, doc.height) };
}
export async function applyLayerMask(layer: ImageLayer): Promise<ImageLayer> {
  if (!layer.maskPngBase64) return layer;
  const pixels = await loadLayerPixels(layer);
  const mask = await rawOf(layer.maskPngBase64);
  const { data } = pixels;
  for (let i = 0; i < data.length; i += 4) {
    const value = (data[i + 3]! * mask.data[i]!) / 255;
    data[i + 3] = pixels.float ? value : Math.round(value);
  }
  return { ...layer, maskPngBase64: null, ...(await pixels.commit(data)) };
}
export async function invertLayerMask(layer: ImageLayer): Promise<ImageLayer> {
  if (!layer.maskPngBase64) return layer;
  const { data, info } = await rawOf(layer.maskPngBase64);
  for (let i = 0; i < data.length; i += 4)
    for (let c = 0; c < 3; c++) data[i + c] = 255 - data[i + c]!;
  return { ...layer, maskPngBase64: await pngOf(data, info.width, info.height) };
}

export function duplicateLayer(layer: ImageLayer): ImageLayer {
  return { ...layer, id: newId(), name: `${layer.name} copy` };
}
export async function mergeLayers(
  doc: ImageDocument,
  layers: ImageLayer[],
  name: string,
): Promise<ImageLayer> {
  const masterBitDepth = layers.reduce<8 | 16 | 32>(
    (deepest, layer) =>
      layer.floatTiffBase64
        ? (Math.max(deepest, layer.floatMasterBitDepth ?? 32) as 16 | 32)
        : deepest,
    8,
  );
  if (masterBitDepth === 8) {
    const png = await exportPng({ ...doc, layers });
    return {
      id: newId(),
      name,
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      pngBase64: png.toString('base64'),
    };
  }
  // Merging float layers composites the full stack in linear float
  // (blend modes, masks, clipping, styles, adjustment/fill layers,
  // smart-filter stacks exact-float), so the merged layer keeps the
  // deepest master depth instead of the preview.
  const rgba = await compositeFloatLayers(layers, doc.width, doc.height);
  return {
    id: newId(),
    name,
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    ...(await masterFields(rgba, doc.width, doc.height, masterBitDepth)),
  };
}

export type SharpInstance = ReturnType<typeof sharp>;

export async function transformLayerPng(
  pngBase64: string,
  fn: (s: SharpInstance) => SharpInstance,
): Promise<string> {
  return (
    await fn(sharp(Buffer.from(pngBase64, 'base64')))
      .png()
      .toBuffer()
  ).toString('base64');
}
export async function mapLayers(
  doc: ImageDocument,
  fn: (s: SharpInstance) => SharpInstance,
  width: number,
  height: number,
  floatMap?: (x: number, y: number) => [number, number] | null,
): Promise<ImageDocument> {
  const layers = await Promise.all(
    doc.layers.map(async (l) => {
      const maskPngBase64 = l.maskPngBase64
        ? await transformLayerPng(l.maskPngBase64, fn)
        : l.maskPngBase64;
      const master = floatMap ? masterPixels(l) : null;
      if (!master || !floatMap)
        return { ...l, pngBase64: await transformLayerPng(l.pngBase64, fn), maskPngBase64 };
      // Geometry on a master layer resamples the linear float pixels;
      // the preview regenerates from the resampled master.
      const rgba = resampleFloatRgba(master, width, height, floatMap);
      return {
        ...l,
        ...(await masterFields(rgba, width, height, l.floatMasterBitDepth ?? 32)),
        maskPngBase64,
      };
    }),
  );
  return { ...doc, width, height, layers, selection: null };
}
export async function cropDocument(
  doc: ImageDocument,
  x: number,
  y: number,
  width: number,
  height: number,
): Promise<ImageDocument> {
  const left = Math.max(0, Math.min(doc.width - 1, Math.round(x)));
  const top = Math.max(0, Math.min(doc.height - 1, Math.round(y)));
  const w = Math.max(1, Math.min(doc.width - left, Math.round(width)));
  const h = Math.max(1, Math.min(doc.height - top, Math.round(height)));
  return mapLayers(
    doc,
    (s) => s.extract({ left, top, width: w, height: h }),
    w,
    h,
    (x, y) => [x + left, y + top],
  );
}
export async function resizeImage(
  doc: ImageDocument,
  width: number,
  height: number,
): Promise<ImageDocument> {
  return mapLayers(
    doc,
    (s) => s.resize(width, height, { fit: 'fill' }),
    width,
    height,
    (x, y) => [((x + 0.5) / width) * doc.width - 0.5, ((y + 0.5) / height) * doc.height - 0.5],
  );
}
export async function resizeCanvas(
  doc: ImageDocument,
  width: number,
  height: number,
  anchor: 'nw' | 'n' | 'ne' | 'w' | 'center' | 'e' | 'sw' | 's' | 'se' = 'center',
): Promise<ImageDocument> {
  const dx = anchor.includes('w')
    ? 0
    : anchor.includes('e')
      ? width - doc.width
      : Math.round((width - doc.width) / 2);
  const dy = anchor.startsWith('n')
    ? 0
    : anchor.startsWith('s')
      ? height - doc.height
      : Math.round((height - doc.height) / 2);
  const layers = await Promise.all(
    doc.layers.map(async (l) => {
      const place = async (pngBase64: string) => {
        const canvas = sharp({
          create: { width, height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
        });
        const input = await sharp(Buffer.from(pngBase64, 'base64'))
          .extract({
            left: Math.max(0, -dx),
            top: Math.max(0, -dy),
            width: Math.min(doc.width, width - Math.max(0, dx), doc.width - Math.max(0, -dx)),
            height: Math.min(doc.height, height - Math.max(0, dy), doc.height - Math.max(0, -dy)),
          })
          .png()
          .toBuffer();
        return (
          await canvas
            .composite([{ input, left: Math.max(0, dx), top: Math.max(0, dy) }])
            .png()
            .toBuffer()
        ).toString('base64');
      };
      const maskPngBase64 = l.maskPngBase64 ? await place(l.maskPngBase64) : l.maskPngBase64;
      const master = masterPixels(l);
      if (!master) return { ...l, pngBase64: await place(l.pngBase64), maskPngBase64 };
      const rgba = resampleFloatRgba(master, width, height, (x, y) => [x - dx, y - dy]);
      return {
        ...l,
        ...(await masterFields(rgba, width, height, l.floatMasterBitDepth ?? 32)),
        maskPngBase64,
      };
    }),
  );
  return { ...doc, width, height, layers, selection: null };
}
export async function rotateDocument(
  doc: ImageDocument,
  op: 'cw' | 'ccw' | '180' | 'flipH' | 'flipV',
): Promise<ImageDocument> {
  const swap = op === 'cw' || op === 'ccw';
  const floatMap = (x: number, y: number): [number, number] =>
    op === 'cw'
      ? [y, doc.height - 1 - x]
      : op === 'ccw'
        ? [doc.width - 1 - y, x]
        : op === '180'
          ? [doc.width - 1 - x, doc.height - 1 - y]
          : op === 'flipH'
            ? [doc.width - 1 - x, y]
            : [x, doc.height - 1 - y];
  return mapLayers(
    doc,
    (s) =>
      op === 'cw'
        ? s.rotate(90)
        : op === 'ccw'
          ? s.rotate(-90)
          : op === '180'
            ? s.rotate(180)
            : op === 'flipH'
              ? s.flop()
              : s.flip(),
    swap ? doc.height : doc.width,
    swap ? doc.width : doc.height,
    floatMap,
  );
}
export async function trimDocument(doc: ImageDocument): Promise<ImageDocument> {
  const composite = await exportPng(doc);
  const { data, info } = await sharp(composite)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let minX = info.width,
    minY = info.height,
    maxX = -1,
    maxY = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3]! > 0) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
  if (maxX < 0) return doc;
  return cropDocument(doc, minX, minY, maxX - minX + 1, maxY - minY + 1);
}

export async function adjustLayer(
  layer: ImageLayer,
  doc: ImageDocument,
  adj: {
    brightness?: number | undefined;
    contrast?: number | undefined;
    saturation?: number | undefined;
    hue?: number | undefined;
    invert?: boolean | undefined;
    grayscale?: boolean | undefined;
  },
): Promise<ImageLayer> {
  const pixels = await loadLayerPixels(layer);
  const { data } = pixels;
  const info = { width: pixels.width, height: pixels.height };
  const brightness = adj.brightness ?? 0,
    contrast = adj.contrast ?? 0,
    saturation = adj.saturation ?? 0,
    hue = ((adj.hue ?? 0) * Math.PI) / 180;
  const factor = (259 * (contrast * 255 + 255)) / (255 * (259 - contrast * 255));
  const cos = Math.cos(hue),
    sin = Math.sin(hue);
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      const i = (y * info.width + x) * 4;
      const a = selectionAlpha(doc.selection, x, y);
      if (!a) continue;
      let r = data[i]!,
        g = data[i + 1]!,
        b = data[i + 2]!;
      if (adj.invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      if (adj.grayscale) {
        const value = 0.299 * r + 0.587 * g + 0.114 * b;
        r = g = b = pixels.float ? value : Math.round(value);
      }
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray + (r - gray) * (1 + saturation);
      g = gray + (g - gray) * (1 + saturation);
      b = gray + (b - gray) * (1 + saturation);
      if (hue) {
        const nr =
          r * (0.299 + 0.701 * cos + 0.168 * sin) +
          g * (0.587 - 0.587 * cos + 0.33 * sin) +
          b * (0.114 - 0.114 * cos - 0.5 * sin);
        const ng =
          r * (0.299 - 0.299 * cos - 0.328 * sin) +
          g * (0.587 + 0.413 * cos + 0.035 * sin) +
          b * (0.114 - 0.114 * cos + 0.292 * sin);
        const nb =
          r * (0.299 - 0.3 * cos + 1.25 * sin) +
          g * (0.587 - 0.588 * cos - 1.05 * sin) +
          b * (0.114 + 0.886 * cos - 0.203 * sin);
        r = nr;
        g = ng;
        b = nb;
      }
      // Float masters keep HDR headroom through the adjustment;
      // 8-bit layers clamp/round exactly as before.
      const apply = (v: number, orig: number) => {
        const adjusted = factor * (v + brightness * 255 - 128) + 128;
        const value = orig * (1 - a) + adjusted * a;
        return pixels.float ? value : Math.max(0, Math.min(255, Math.round(value)));
      };
      data[i] = apply(r, data[i]!);
      data[i + 1] = apply(g, data[i + 1]!);
      data[i + 2] = apply(b, data[i + 2]!);
    }
  return { ...layer, ...(await pixels.commit(data)) };
}

/**
 * Float TIFF export of a 32-bit document: the full layer stack
 * composites in linear float (`compositeFloatLayers` — blend
 * modes, masks, clipping, styles, fill opacity, adjustment/fill
 * layers, smart-filter stacks exact-float on a master). Layers
 * without a master contribute their preview linearised from sRGB,
 * so nothing visible silently vanishes.
 */
async function exportFloatTiff(doc: ImageDocument): Promise<Buffer> {
  const rgba = await compositeFloatLayers(doc.layers, doc.width, doc.height);
  return floatTiff(doc.width, doc.height, rgba);
}

export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'tiff' | 'gif' | 'avif' | 'exr' | 'hdr';

/** HDR export choices; every value is user-configurable at export. */
export interface HdrExportOptions {
  /** EXR channel depth; defaults to float for 32-bit docs, else half. */
  exrPixelType?: 'half' | 'float' | undefined;
  exrCompression?: ExrCompression | undefined;
  /** Write the EXR alpha channel (associated alpha); default true. */
  exrAlpha?: boolean | undefined;
  /** Radiance RLE scanlines where the width allows; default true. */
  hdrRle?: boolean | undefined;
}

export async function exportImage(
  doc: ImageDocument,
  format: ExportFormat,
  quality = 90,
  scale = 1,
  hdr: HdrExportOptions = {},
): Promise<Buffer> {
  if (format === 'exr' || format === 'hdr') {
    // HDR formats export the float composite at any document depth:
    // masters keep values outside 0..1, 8-bit layers linearise.
    const width = Math.max(1, Math.round(doc.width * scale));
    const height = Math.max(1, Math.round(doc.height * scale));
    const composite = await compositeFloatLayers(doc.layers, doc.width, doc.height);
    const rgba =
      scale === 1
        ? composite
        : resampleFloatRgba(
            { width: doc.width, height: doc.height, rgba: composite },
            width,
            height,
            (x, y) => [
              ((x + 0.5) / width) * doc.width - 0.5,
              ((y + 0.5) / height) * doc.height - 0.5,
            ],
          );
    return format === 'exr'
      ? encodeExrRgba(width, height, rgba, {
          pixelType: hdr.exrPixelType ?? (doc.bitDepth === 32 ? 'float' : 'half'),
          compression: hdr.exrCompression ?? 'zip',
          includeAlpha: hdr.exrAlpha ?? true,
        })
      : encodeRadianceHdr(width, height, rgba, { rle: hdr.hdrRle ?? true });
  }
  if (format === 'tiff' && doc.bitDepth === 32 && scale === 1) return exportFloatTiff(doc);
  let pipeline = sharp(await exportPng(doc));
  if (scale !== 1)
    pipeline = pipeline.resize(
      Math.max(1, Math.round(doc.width * scale)),
      Math.max(1, Math.round(doc.height * scale)),
    );
  if (format === 'jpeg')
    return pipeline.flatten({ background: '#ffffff' }).jpeg({ quality }).toBuffer();
  if (format === 'webp') return pipeline.webp({ quality }).toBuffer();
  // Depth-carrying formats export from the float composite: TIFF is
  // 32-bit float at depth 32 and 16-bit integer at depth 16; PNG caps
  // at 16-bit, so a 32-bit document exports clamped 16-bit PNG. A
  // scaled export resamples the float composite, not the preview.
  if ((format === 'tiff' || format === 'png') && (doc.bitDepth ?? 8) >= 16) {
    const width = Math.max(1, Math.round(doc.width * scale));
    const height = Math.max(1, Math.round(doc.height * scale));
    const composite = await compositeFloatLayers(doc.layers, doc.width, doc.height);
    const rgba =
      scale === 1
        ? composite
        : resampleFloatRgba(
            { width: doc.width, height: doc.height, rgba: composite },
            width,
            height,
            (x, y) => [
              ((x + 0.5) / width) * doc.width - 0.5,
              ((y + 0.5) / height) * doc.height - 0.5,
            ],
          );
    if (format === 'tiff' && doc.bitDepth === 32) return floatTiff(width, height, rgba);
    return encodeDepth16(rgba, width, height, format);
  }
  if (format === 'tiff') return pipeline.tiff({ quality }).toBuffer();
  if (format === 'gif') return pipeline.gif().toBuffer();
  if (format === 'avif') return pipeline.avif({ quality }).toBuffer();
  return pipeline.png().toBuffer();
}
