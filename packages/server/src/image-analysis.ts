import { type AnalysisPoint, toLogical } from '@dockflow/plugin-image/functions/image-analysis';
import sharp from 'sharp';
import { colorReadout } from './image-color';
import { compositeRaw, type ImageDocument, type ImageLayer, selectionMask } from './image-core';
import { clamp255, decodeLayer, encodePng } from './image-raw';

/** Slice 9 server analysis: colour-sampler readouts, selection measurement,
 * history/art-history brush, DICOM/FITS-style windowing. All pixel work is
 * server-side; geometry/scale math lives in plugins/image/functions/image-analysis.ts. */

export async function samplerReadouts(doc: ImageDocument) {
  const raw = await compositeRaw(doc);
  return (doc.colorSamplers ?? []).map((sampler) => {
    const half = Math.floor(Math.max(1, sampler.size) / 2);
    let r = 0;
    let g = 0;
    let b = 0;
    let a = 0;
    let n = 0;
    for (
      let y = Math.max(0, sampler.y - half);
      y <= Math.min(doc.height - 1, sampler.y + half);
      y++
    )
      for (
        let x = Math.max(0, sampler.x - half);
        x <= Math.min(doc.width - 1, sampler.x + half);
        x++
      ) {
        const i = (y * doc.width + x) * 4;
        r += raw.data[i]!;
        g += raw.data[i + 1]!;
        b += raw.data[i + 2]!;
        a += raw.data[i + 3]!;
        n++;
      }
    const avg = (v: number) => (n ? Math.round(v / n) : 0);
    return {
      id: sampler.id,
      x: sampler.x,
      y: sampler.y,
      size: sampler.size,
      alpha: avg(a),
      ...colorReadout(avg(r), avg(g), avg(b)),
    };
  });
}

/** Measure the active selection: area (mask-weighted px^2), perimeter
 * (boundary edges), centroid, bounding box, mean colour — converted
 * through the document measurement scale. Null when no selection. */
export async function measureSelection(doc: ImageDocument) {
  const mask = selectionMask(doc);
  if (!mask) return null;
  const raw = await compositeRaw(doc);
  let area = 0;
  let perimeter = 0;
  let cx = 0;
  let cy = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  let minX = doc.width;
  let minY = doc.height;
  let maxX = -1;
  let maxY = -1;
  const at = (x: number, y: number) =>
    x < 0 || y < 0 || x >= doc.width || y >= doc.height ? 0 : mask[y * doc.width + x]!;
  for (let y = 0; y < doc.height; y++)
    for (let x = 0; x < doc.width; x++) {
      const w = at(x, y);
      if (w <= 0) continue;
      area += w;
      cx += x * w;
      cy += y * w;
      const i = (y * doc.width + x) * 4;
      r += raw.data[i]! * w;
      g += raw.data[i + 1]! * w;
      b += raw.data[i + 2]! * w;
      if (w > 0.5) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        if (at(x - 1, y) <= 0.5) perimeter++;
        if (at(x + 1, y) <= 0.5) perimeter++;
        if (at(x, y - 1) <= 0.5) perimeter++;
        if (at(x, y + 1) <= 0.5) perimeter++;
      }
    }
  if (!area) return null;
  const scale = doc.measurementScale ?? null;
  const resolution = doc.resolution ?? 72;
  return {
    areaPx: area,
    area: toLogical(area, 'area', scale, resolution),
    perimeterPx: perimeter,
    perimeter: toLogical(perimeter, 'distance', scale, resolution),
    centroid: { x: cx / area, y: cy / area },
    bounds: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 },
    meanColor: colorReadout(Math.round(r / area), Math.round(g / area), Math.round(b / area)),
  };
}

/** History brush: paint pixels back from a snapshot/history source.
 * Art-history mode stamps the source colour at each dab centre with a
 * seeded impressionist jitter instead of restoring exact pixels. */
export async function historyBrushStroke(
  doc: ImageDocument,
  layer: ImageLayer,
  sourcePngBase64: string,
  stroke: {
    points: AnalysisPoint[];
    size: number;
    hardness: number;
    opacity: number;
    mode: 'history' | 'art-history';
    seed?: number | undefined;
  },
): Promise<ImageLayer> {
  const target = await decodeLayer(layer);
  const { data: source } = await sharp(Buffer.from(sourcePngBase64, 'base64'))
    .resize(doc.width, doc.height, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const mask = selectionMask(doc);
  const radius = Math.max(0.5, stroke.size / 2);
  const inner = radius * Math.max(0, Math.min(1, stroke.hardness));
  let rngState = (stroke.seed ?? 1) >>> 0 || 1;
  const rand = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  };
  for (const point of stroke.points) {
    const jitter = stroke.mode === 'art-history' ? radius * 0.6 : 0;
    const cx = point.x + (rand() - 0.5) * 2 * jitter;
    const cy = point.y + (rand() - 0.5) * 2 * jitter;
    const sampleX = Math.max(0, Math.min(doc.width - 1, Math.round(point.x)));
    const sampleY = Math.max(0, Math.min(doc.height - 1, Math.round(point.y)));
    const si = (sampleY * doc.width + sampleX) * 4;
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      if (y < 0 || y >= doc.height) continue;
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        if (x < 0 || x >= doc.width) continue;
        const d = Math.hypot(x - cx, y - cy);
        if (d > radius) continue;
        const falloff = d <= inner ? 1 : 1 - (d - inner) / Math.max(0.001, radius - inner);
        let a = falloff * Math.max(0, Math.min(1, stroke.opacity));
        if (mask) a *= mask[y * doc.width + x]!;
        if (a <= 0) continue;
        const i = (y * doc.width + x) * 4;
        const src = stroke.mode === 'art-history' ? si : i;
        for (let c = 0; c < 4; c++)
          target.data[i + c] = clamp255(target.data[i + c]! * (1 - a) + source[src + c]! * a);
      }
    }
  }
  return { ...layer, pngBase64: await encodePng(target.data, doc.width, doc.height) };
}

/** DICOM window/level + FITS stretch equivalents over the composite:
 * linear window (centre/width, optional invert) or asinh/log/sqrt stretch,
 * rendered to a new layer PNG. Honest scope: 8-bit backing store, so this
 * is the display transform, not 16-bit DICOM/FITS file decode. */
export async function windowLevelLayer(
  doc: ImageDocument,
  options: {
    mode: 'window' | 'asinh' | 'log' | 'sqrt' | 'histogram-equalize';
    center: number;
    width: number;
    invert?: boolean | undefined;
  },
): Promise<string> {
  const raw = await compositeRaw(doc);
  const out = Buffer.alloc(raw.data.length);
  const lo = options.center - options.width / 2;
  const span = Math.max(1, options.width);
  // Histogram equalisation LUT over luminance.
  const lut = new Array<number>(256).fill(0);
  if (options.mode === 'histogram-equalize') {
    const hist = new Array<number>(256).fill(0);
    let n = 0;
    for (let i = 0; i < raw.data.length; i += 4) {
      if (!raw.data[i + 3]) continue;
      hist[
        Math.round(0.2126 * raw.data[i]! + 0.7152 * raw.data[i + 1]! + 0.0722 * raw.data[i + 2]!)
      ]!++;
      n++;
    }
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v]!;
      lut[v] = n ? (acc / n) * 255 : v;
    }
  }
  const map = (v: number) => {
    let t: number;
    if (options.mode === 'window') t = ((v - lo) / span) * 255;
    else if (options.mode === 'asinh') t = (Math.asinh(v / 16) / Math.asinh(255 / 16)) * 255;
    else if (options.mode === 'log') t = (Math.log1p(v) / Math.log1p(255)) * 255;
    else if (options.mode === 'sqrt') t = Math.sqrt(v / 255) * 255;
    else t = lut[Math.max(0, Math.min(255, Math.round(v)))]!;
    return clamp255(options.invert ? 255 - t : t);
  };
  for (let i = 0; i < raw.data.length; i += 4) {
    out[i] = map(raw.data[i]!);
    out[i + 1] = map(raw.data[i + 1]!);
    out[i + 2] = map(raw.data[i + 2]!);
    out[i + 3] = raw.data[i + 3]!;
  }
  return encodePng(out, doc.width, doc.height);
}
