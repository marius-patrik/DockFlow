/** Part 2 of 2 — split from ../image-color.ts; entry re-exports all parts. */

import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { PDFDocument, rgb as pdfRgb } from 'pdf-lib';
import sharp from 'sharp';
import {
  adjustLayer,
  compositeRaw,
  type ImageDocument,
  type ImageLayer,
  resizeImage,
} from '../image-core';
import { applyFilterToLayer, type FilterId, type FilterParams } from '../image-filters';
import type { ColorMode, RenderingIntent, WorkingProfile } from './part-01';
import {
  clamp255,
  convertColorMode,
  convertToProfile,
  flatLayer,
  luminance,
  pngBase64Of,
  rgbToCmyk,
} from './part-01';

/** Per-channel + luminance histogram with summary statistics. */
export async function histogram(doc: ImageDocument) {
  const raw = await compositeRaw(doc);
  const bins = {
    r: new Array<number>(256).fill(0),
    g: new Array<number>(256).fill(0),
    b: new Array<number>(256).fill(0),
    luminance: new Array<number>(256).fill(0),
  };
  let n = 0;
  let sum = 0;
  let sumSq = 0;
  let clippedShadow = 0;
  let clippedHighlight = 0;
  for (let i = 0; i < raw.data.length; i += 4) {
    if (!raw.data[i + 3]) continue;
    n++;
    const r = raw.data[i] ?? 0;
    const g = raw.data[i + 1] ?? 0;
    const b = raw.data[i + 2] ?? 0;
    bins.r[r] = (bins.r[r] ?? 0) + 1;
    bins.g[g] = (bins.g[g] ?? 0) + 1;
    bins.b[b] = (bins.b[b] ?? 0) + 1;
    const lum = clamp255(luminance(r, g, b));
    bins.luminance[lum] = (bins.luminance[lum] ?? 0) + 1;
    sum += lum;
    sumSq += lum * lum;
    if (lum === 0) clippedShadow++;
    if (lum === 255) clippedHighlight++;
  }
  const mean = n ? sum / n : 0;
  let median = 0;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += bins.luminance[v] ?? 0;
    if (acc >= n / 2) {
      median = v;
      break;
    }
  }
  return {
    bins,
    pixels: n,
    mean,
    median,
    stddev: n ? Math.sqrt(Math.max(0, sumSq / n - mean * mean)) : 0,
    clippedShadowPct: n ? (clippedShadow / n) * 100 : 0,
    clippedHighlightPct: n ? (clippedHighlight / n) * 100 : 0,
  };
}

/** CMYK separation plates (ink shown black on white) + coverage/ink-limit stats. */
export async function separations(doc: ImageDocument, inkLimitPct = 300) {
  const raw = await compositeRaw(doc);
  const names = ['cyan', 'magenta', 'yellow', 'black'] as const;
  const plates = names.map(() => Buffer.alloc(raw.width * raw.height * 4, 255));
  const coverage = [0, 0, 0, 0];
  let overLimit = 0;
  let n = 0;
  let maxInk = 0;
  for (let p = 0, i = 0; i < raw.data.length; i += 4, p++) {
    const cmyk = rgbToCmyk(raw.data[i] ?? 0, raw.data[i + 1] ?? 0, raw.data[i + 2] ?? 0, 1, 4);
    const total = (cmyk[0] + cmyk[1] + cmyk[2] + cmyk[3]) * 100;
    if (raw.data[i + 3]) {
      n++;
      maxInk = Math.max(maxInk, total);
      if (total > inkLimitPct) overLimit++;
    }
    cmyk.forEach((v, ch) => {
      coverage[ch] = (coverage[ch] ?? 0) + v;
      const plate = plates[ch];
      if (!plate) return;
      const gray = clamp255(255 * (1 - v));
      plate[p * 4] = gray;
      plate[p * 4 + 1] = gray;
      plate[p * 4 + 2] = gray;
      plate[p * 4 + 3] = 255;
    });
  }
  const result = [];
  for (let ch = 0; ch < 4; ch++) {
    const plate = plates[ch];
    if (!plate) continue;
    result.push({
      channel: names[ch],
      coveragePct: n ? ((coverage[ch] ?? 0) / n) * 100 : 0,
      pngBase64: await pngBase64Of({ data: plate, width: raw.width, height: raw.height }),
    });
  }
  return {
    plates: result,
    maxInkPct: maxInk,
    overLimitPct: n ? (overLimit / n) * 100 : 0,
    inkLimitPct,
  };
}

export interface SaveForWebOptions {
  format: 'jpeg' | 'png' | 'gif' | 'webp';
  quality?: number | undefined;
  width?: number | undefined;
  colors?: number | undefined;
  matte?: { r: number; g: number; b: number } | undefined;
  convertToSrgb?: boolean | undefined;
}

/** Save for Web (legacy): optimised web export with size readout. */
export async function saveForWeb(
  doc: ImageDocument,
  options: SaveForWebOptions,
): Promise<{ buffer: Buffer; bytes: number; width: number; height: number }> {
  const source =
    options.convertToSrgb && (doc.profile ?? 'srgb') !== 'srgb'
      ? await convertToProfile(doc, 'srgb')
      : doc;
  const raw = await compositeRaw(source);
  let pipeline = sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  });
  let width = raw.width;
  let height = raw.height;
  if (options.width && options.width !== raw.width) {
    height = Math.max(1, Math.round((raw.height * options.width) / raw.width));
    width = options.width;
    pipeline = pipeline.resize(width, height);
  }
  const matte = options.matte ?? { r: 255, g: 255, b: 255 };
  const quality = options.quality ?? 80;
  let buffer: Buffer;
  if (options.format === 'jpeg')
    buffer = await pipeline
      .flatten({ background: matte })
      .jpeg({ quality, mozjpeg: true })
      .toBuffer();
  else if (options.format === 'webp') buffer = await pipeline.webp({ quality }).toBuffer();
  else if (options.format === 'gif')
    buffer = await pipeline.gif({ colours: Math.min(256, options.colors ?? 256) }).toBuffer();
  else
    buffer = await pipeline
      .png(
        options.colors
          ? { palette: true, colours: Math.min(256, options.colors), quality }
          : { compressionLevel: 9 },
      )
      .toBuffer();
  return { buffer, bytes: buffer.length, width, height };
}

/**
 * Print PDF: page sized from document resolution, optional crop +
 * registration marks, output-intent name recorded in metadata.
 * (Press validation / true PDF/X conformance is not claimed.)
 */
export async function exportPdf(
  doc: ImageDocument,
  options: {
    marks?: boolean | undefined;
    outputIntent?: string | undefined;
    quality?: number | undefined;
  } = {},
): Promise<Buffer> {
  const raw = await compositeRaw(doc);
  const jpeg = await sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: options.quality ?? 92 })
    .toBuffer();
  const pdf = await PDFDocument.create();
  const image = await pdf.embedJpg(jpeg);
  const dpi = doc.resolution ?? 72;
  const wPt = (doc.width / dpi) * 72;
  const hPt = (doc.height / dpi) * 72;
  const bleed = options.marks ? 36 : 0;
  const page = pdf.addPage([wPt + bleed * 2, hPt + bleed * 2]);
  page.drawImage(image, { x: bleed, y: bleed, width: wPt, height: hPt });
  if (options.marks) {
    const ink = pdfRgb(0, 0, 0);
    const corners: [number, number][] = [
      [bleed, bleed],
      [bleed + wPt, bleed],
      [bleed, bleed + hPt],
      [bleed + wPt, bleed + hPt],
    ];
    for (const [cx, cy] of corners) {
      const sx = cx === bleed ? -1 : 1;
      const sy = cy === bleed ? -1 : 1;
      page.drawLine({
        start: { x: cx + sx * 6, y: cy },
        end: { x: cx + sx * 30, y: cy },
        thickness: 0.5,
        color: ink,
      });
      page.drawLine({
        start: { x: cx, y: cy + sy * 6 },
        end: { x: cx, y: cy + sy * 30 },
        thickness: 0.5,
        color: ink,
      });
    }
    // Registration marks centred on each edge.
    const regs: [number, number][] = [
      [bleed + wPt / 2, bleed - 18],
      [bleed + wPt / 2, bleed + hPt + 18],
      [bleed - 18, bleed + hPt / 2],
      [bleed + wPt + 18, bleed + hPt / 2],
    ];
    for (const [cx, cy] of regs) {
      page.drawCircle({ x: cx, y: cy, size: 7, borderWidth: 0.5, borderColor: ink });
      page.drawLine({
        start: { x: cx - 10, y: cy },
        end: { x: cx + 10, y: cy },
        thickness: 0.5,
        color: ink,
      });
      page.drawLine({
        start: { x: cx, y: cy - 10 },
        end: { x: cx, y: cy + 10 },
        thickness: 0.5,
        color: ink,
      });
    }
  }
  pdf.setTitle(doc.name);
  pdf.setProducer('Dockflow Image');
  pdf.setKeywords([
    `colorMode:${doc.colorMode ?? 'rgb'}`,
    `profile:${doc.profile ?? 'srgb'}`,
    `outputIntent:${options.outputIntent ?? 'generic-cmyk'}`,
  ]);
  return Buffer.from(await pdf.save());
}

// --- Actions / batch ---

export type ActionStep =
  | {
      kind: 'adjust';
      brightness?: number | undefined;
      contrast?: number | undefined;
      saturation?: number | undefined;
      hue?: number | undefined;
      invert?: boolean | undefined;
      grayscale?: boolean | undefined;
    }
  | { kind: 'filter'; filter: FilterId; params?: FilterParams | undefined }
  | { kind: 'resize'; width: number; height: number }
  | { kind: 'convertMode'; mode: ColorMode; colors?: number | undefined }
  | { kind: 'convertProfile'; profile: WorkingProfile; intent?: RenderingIntent | undefined }
  | { kind: 'flatten' };

/** Play a recorded action (ordered steps) against a document, server-side. */
export async function runAction(doc: ImageDocument, steps: ActionStep[]): Promise<ImageDocument> {
  let current = doc;
  for (const step of steps) {
    if (step.kind === 'adjust' || step.kind === 'filter') {
      const layers: ImageLayer[] = [];
      for (const layer of current.layers) {
        if (layer.kind === 'adjustment' || layer.kind === 'fill') {
          layers.push(layer);
          continue;
        }
        layers.push(
          step.kind === 'adjust'
            ? await adjustLayer(layer, current, step)
            : await applyFilterToLayer(layer, step.filter, step.params ?? {}),
        );
      }
      current = { ...current, layers };
    } else if (step.kind === 'resize') {
      current = await resizeImage(current, step.width, step.height);
    } else if (step.kind === 'convertMode') {
      current = await convertColorMode(current, step.mode, omitUndefined({ colors: step.colors }));
    } else if (step.kind === 'convertProfile') {
      current = await convertToProfile(current, step.profile, step.intent);
    } else if (step.kind === 'flatten') {
      const raw = await compositeRaw(current);
      current = { ...current, layers: [await flatLayer(current, raw, 'Background')] };
    }
  }
  return current;
}
