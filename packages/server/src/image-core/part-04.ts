import sharp from 'sharp';
import { compositeFloatLayers, floatTiffPixels, srgbToLinear } from '../image-hdr';
import type { ImageDocument, ImageLayer } from './part-01';
import { newId } from './part-01';
import type { Rgb } from './part-03';
import { exportPng, pngOf, rawOf, selectionAlpha } from './part-03';

export async function sampleColor(
  doc: ImageDocument,
  x: number,
  y: number,
  size: number,
  layerId?: string,
): Promise<Rgb & { a: number; hex: string }> {
  const source = layerId
    ? Buffer.from(doc.layers.find((l) => l.id === layerId)?.pngBase64 ?? '', 'base64')
    : await exportPng(doc);
  const { data, info } = await sharp(source)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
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
  const avg = (v: number) => (n ? Math.round(v / n) : 0);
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
  const { data, info } = await rawOf(layer.pngBase64);
  const mask = await rawOf(layer.maskPngBase64);
  for (let i = 0; i < data.length; i += 4)
    data[i + 3] = Math.round((data[i + 3]! * mask.data[i]!) / 255);
  return { ...layer, maskPngBase64: null, pngBase64: await pngOf(data, info.width, info.height) };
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
): Promise<ImageDocument> {
  const layers = await Promise.all(
    doc.layers.map(async (l) => ({
      ...l,
      pngBase64: await transformLayerPng(l.pngBase64, fn),
      maskPngBase64: l.maskPngBase64
        ? await transformLayerPng(l.maskPngBase64, fn)
        : l.maskPngBase64,
    })),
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
  return mapLayers(doc, (s) => s.extract({ left, top, width: w, height: h }), w, h);
}
export async function resizeImage(
  doc: ImageDocument,
  width: number,
  height: number,
): Promise<ImageDocument> {
  return mapLayers(doc, (s) => s.resize(width, height, { fit: 'fill' }), width, height);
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
      return {
        ...l,
        pngBase64: await place(l.pngBase64),
        maskPngBase64: l.maskPngBase64 ? await place(l.maskPngBase64) : l.maskPngBase64,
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
  const { data, info } = await rawOf(layer.pngBase64);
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
      if (adj.grayscale) r = g = b = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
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
      const apply = (v: number, orig: number) => {
        const adjusted = factor * (v + brightness * 255 - 128) + 128;
        return Math.max(0, Math.min(255, Math.round(orig * (1 - a) + adjusted * a)));
      };
      data[i] = apply(r, data[i]!);
      data[i + 1] = apply(g, data[i + 1]!);
      data[i + 2] = apply(b, data[i + 2]!);
    }
  return { ...layer, pngBase64: await pngOf(data, info.width, info.height) };
}

/**
 * Float TIFF export of a 32-bit document: visible layers composite in
 * linear float (normal blend, opacity, alpha). A layer's float master
 * is the source of truth; layers without one contribute their preview
 * linearised from sRGB, so nothing visible silently vanishes. Other
 * blend modes and adjustment/fill layers export through their preview.
 */
export async function exportFloatTiff(doc: ImageDocument): Promise<Buffer> {
  const layers: { rgba: Float32Array; opacity: number }[] = [];
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const master = layer.floatTiffBase64
      ? floatTiffPixels(Buffer.from(layer.floatTiffBase64, 'base64'))
      : null;
    if (master && master.width === doc.width && master.height === doc.height) {
      layers.push({ rgba: master.rgba, opacity: layer.opacity });
      continue;
    }
    const { data, info } = await rawOf(layer.pngBase64);
    const rgba = new Float32Array(doc.width * doc.height * 4);
    for (let pixel = 0; pixel < doc.width * doc.height; pixel++) {
      if (info.width !== doc.width || info.height !== doc.height) break;
      for (let channel = 0; channel < 3; channel++)
        rgba[pixel * 4 + channel] = srgbToLinear((data[pixel * 4 + channel] ?? 0) / 255);
      rgba[pixel * 4 + 3] = (data[pixel * 4 + 3] ?? 0) / 255;
    }
    layers.push({ rgba, opacity: layer.opacity });
  }
  return compositeFloatLayers(layers, doc.width, doc.height);
}

export type ExportFormat = 'png' | 'jpeg' | 'webp' | 'tiff' | 'gif' | 'avif';
export async function exportImage(
  doc: ImageDocument,
  format: ExportFormat,
  quality = 90,
  scale = 1,
): Promise<Buffer> {
  let pipeline = sharp(await exportPng(doc));
  if (scale !== 1)
    pipeline = pipeline.resize(
      Math.max(1, Math.round(doc.width * scale)),
      Math.max(1, Math.round(doc.height * scale)),
    );
  if (format === 'jpeg')
    return pipeline.flatten({ background: '#ffffff' }).jpeg({ quality }).toBuffer();
  if (format === 'webp') return pipeline.webp({ quality }).toBuffer();
  if (format === 'tiff' && doc.bitDepth === 32 && scale === 1) return exportFloatTiff(doc);
  if (format === 'tiff') return pipeline.tiff({ quality }).toBuffer();
  if (format === 'gif') return pipeline.gif().toBuffer();
  if (format === 'avif') return pipeline.avif({ quality }).toBuffer();
  return pipeline.png().toBuffer();
}
