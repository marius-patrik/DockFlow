/** Part 1 of 4 — split from ../image-core.ts; entry re-exports all parts. */

import type {
  ColorSampler,
  CountGroup,
  HistoryOptions,
  MeasurementEntry,
  MeasurementScale,
} from '@dockflow/plugin-image/functions/image-analysis';
import { type AutomationState } from '@dockflow/plugin-image/functions/image-automation';
import { extractPsdIcc, parseIccProfile, recognisedIccSpaceId } from '@dockflow/plugin-image/functions/image-colour';
import { type DataSet, type ImageTimeline, type ImageVariable } from '@dockflow/plugin-image/functions/image-timeline';
import { type Layer as PsdLayer, readPsd } from 'ag-psd';
import sharp from 'sharp';
import { ensureAgPsdCanvas } from '../ensure-ag-psd-canvas';
import { type GenerativeParams, type ProvenanceRecord } from '../image-ai-types';
import { type BitDepth, type ColorMode, type DuotoneInk, type ProofSetup, type WorkingProfile } from '../image-color';
import { loadLayerPixels, type MasterBitDepth } from '../image-depth';
import { type SmartFilter } from '../image-filters';
import { type RawMask, type RawPreset, type RawSettings } from '../image-raw';
import { type FrameParams, type ShapeParams, type TextParams, type WorkPath } from '../image-type-shape';
import { selectionAlpha } from './part-03';

export type BlendMode =
  | 'normal'
  | 'dissolve'
  | 'darken'
  | 'multiply'
  | 'color-burn'
  | 'linear-burn'
  | 'darker-color'
  | 'lighten'
  | 'screen'
  | 'color-dodge'
  | 'linear-dodge'
  | 'lighter-color'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'vivid-light'
  | 'linear-light'
  | 'pin-light'
  | 'hard-mix'
  | 'difference'
  | 'exclusion'
  | 'subtract'
  | 'divide'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'
  | 'behind'
  | 'clear';
export type AdjustmentType =
  | 'brightness-contrast'
  | 'levels'
  | 'curves'
  | 'exposure'
  | 'vibrance'
  | 'hue-saturation'
  | 'color-balance'
  | 'black-white'
  | 'photo-filter'
  | 'channel-mixer'
  | 'invert'
  | 'posterize'
  | 'threshold'
  | 'gradient-map'
  | 'color-lookup'
  | 'selective-color'
  | 'shadows-highlights'
  | 'hdr-toning'
  | 'desaturate'
  | 'match-color'
  | 'replace-color'
  | 'equalize'
  | 'variations';
export interface AdjustmentParams {
  brightness?: number | undefined;
  contrast?: number | undefined;
  saturation?: number | undefined;
  hue?: number | undefined;
  lightness?: number | undefined;
  vibrance?: number | undefined;
  exposure?: number | undefined;
  offset?: number | undefined;
  gamma?: number | undefined;
  levels?: number | undefined;
  threshold?: number | undefined;
  inputBlack?: number | undefined;
  inputWhite?: number | undefined;
  outputBlack?: number | undefined;
  outputWhite?: number | undefined;
  curvePoints?: { x: number; y: number }[] | undefined;
  color?: { r: number; g: number; b: number } | undefined;
  density?: number | undefined;
  shadows?: number[] | undefined;
  midtones?: number[] | undefined;
  highlights?: number[] | undefined;
  mixer?: number[][] | undefined;
  colorA?: { r: number; g: number; b: number } | undefined;
  colorB?: { r: number; g: number; b: number } | undefined;
  reverse?: boolean | undefined;
  /** Slice 19 (§34): remaining adjustment parameters. */
  lutGrade?: 'identity' | 'warm' | 'cool' | 'mono' | 'contrast' | undefined;
  selectiveRange?:
    | 'reds'
    | 'yellows'
    | 'greens'
    | 'cyans'
    | 'blues'
    | 'magentas'
    | 'whites'
    | 'neutrals'
    | 'blacks'
    | undefined;
  selectiveCmyk?: number[] | undefined;
  selectiveRelative?: boolean | undefined;
  shadowAmount?: number | undefined;
  highlightAmount?: number | undefined;
  /** Shadows/Highlights (amounts 0..1, tone 0..100, radius px). */
  shadowTone?: number | undefined;
  highlightTone?: number | undefined;
  shadowRadius?: number | undefined;
  highlightRadius?: number | undefined;
  colourCorrection?: number | undefined;
  midtoneContrast?: number | undefined;
  blackClip?: number | undefined;
  whiteClip?: number | undefined;
  /** HDR Toning method + local-adaptation controls (0..100 unless noted). */
  hdrMethod?:
    | 'exposure-gamma'
    | 'highlight-compression'
    | 'equalize-histogram'
    | 'local-adaptation'
    | 'curve'
    | undefined;
  hdrRadius?: number | undefined;
  hdrStrength?: number | undefined;
  hdrDetail?: number | undefined;
  hdrShadow?: number | undefined;
  hdrHighlight?: number | undefined;
  matchMean?: number[] | undefined;
  matchStd?: number[] | undefined;
  replaceFrom?: { r: number; g: number; b: number } | undefined;
  replaceTo?: { r: number; g: number; b: number } | undefined;
  fuzziness?: number | undefined;
  equalizeCdf?: number[] | undefined;
  variation?:
    | 'more-red'
    | 'more-green'
    | 'more-blue'
    | 'more-cyan'
    | 'more-magenta'
    | 'more-yellow'
    | 'lighter'
    | 'darker'
    | 'more-saturated'
    | 'less-saturated'
    | undefined;
}
export interface LayerStyle {
  dropShadow?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        angle: number;
        distance: number;
        size: number;
        spread?: number | undefined;
      }
    | undefined;
  outerGlow?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        size: number;
        spread?: number | undefined;
      }
    | undefined;
  innerShadow?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        angle: number;
        distance: number;
        size: number;
      }
    | undefined;
  innerGlow?: { enabled: boolean; color: RgbLike; opacity: number; size: number } | undefined;
  stroke?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        size: number;
        position: 'outside' | 'inside' | 'center';
      }
    | undefined;
  colorOverlay?:
    | { enabled: boolean; color: RgbLike; opacity: number; blendMode?: BlendMode | undefined }
    | undefined;
  gradientOverlay?:
    | {
        enabled: boolean;
        colorA: RgbLike;
        colorB: RgbLike;
        opacity: number;
        angle: number;
        style: 'linear' | 'radial';
        reverse?: boolean | undefined;
      }
    | undefined;
  satin?:
    | {
        enabled: boolean;
        color: RgbLike;
        opacity: number;
        angle: number;
        distance: number;
        size: number;
        invert?: boolean | undefined;
      }
    | undefined;
  bevel?:
    | {
        enabled: boolean;
        depth: number;
        size: number;
        angle: number;
        highlightOpacity: number;
        shadowOpacity: number;
      }
    | undefined;
}
export type RgbLike = { r: number; g: number; b: number };
export interface ImageLayer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  pngBase64: string;
  /** Linear float master (32-bit TIFF, base64, canvas-sized) for
   * 16/32-bit layers: values outside 0..1 live here at 32-bit depth,
   * full uint16 precision at 16-bit; pngBase64 is the clamped 8-bit
   * preview cache. Pixel tools edit the master and regenerate the
   * preview. Document bitDepth is the deepest master depth. */
  floatTiffBase64?: string | undefined;
  /** Depth the float master carries; absent = 32 (HDR float). */
  floatMasterBitDepth?: MasterBitDepth | undefined;
  /** Generative layer state (slice 8): prompt, seed, variations. */
  generative?: GenerativeParams | undefined;
  maskPngBase64?: string | null | undefined;
  maskEnabled?: boolean | undefined;
  kind?:
    | 'raster'
    | 'adjustment'
    | 'fill'
    | 'smart'
    | 'text'
    | 'shape'
    | 'frame'
    | 'generative'
    | undefined;
  /** Type/shape/frame parameters (slice 6); pngBase64 is the rendered cache. */
  text?: TextParams | undefined;
  shape?: ShapeParams | undefined;
  frame?: FrameParams | undefined;
  adjustment?: { type: AdjustmentType; params: AdjustmentParams } | undefined;
  fill?:
    | {
        type: 'solid' | 'gradient';
        color: RgbLike;
        colorB?: RgbLike | undefined;
        angle?: number | undefined;
        style?: 'linear' | 'radial' | undefined;
        reverse?: boolean | undefined;
      }
    | undefined;
  clipped?: boolean | undefined;
  fillOpacity?: number | undefined;
  styles?: LayerStyle | undefined;
  smartSourcePngBase64?: string | undefined;
  /** Placed smart-object provenance (slice 23, §38): embedded/linked
   * source, its untransformed size, and the transform-on-place rect. */
  placed?:
    | {
        linked: boolean;
        sourceName: string;
        sourceRef?: string | undefined;
        sourceHash?: string | undefined;
        sourceWidth: number;
        sourceHeight: number;
        rect: { x: number; y: number; width: number; height: number; rotation: number };
        rasterise?: string | undefined;
        profileAssumption?: string | undefined;
      }
    | undefined;
  /** Non-destructive filter stack (slice 4), applied in order at composite. */
  smartFilters?: SmartFilter[] | undefined;
  /** Camera Raw develop state (slice 7): untouched source + settings. */
  /** Placed stock asset (slice 13); watermarked pixels until licensed. */
  stock?: { assetId: string; licensed: boolean } | undefined;
  /** Screen-reader description (slice 14, §25). */
  altText?: string | null | undefined;
  rawSourcePngBase64?: string | undefined;
  /**
   * Complete-in-ACR HDR layer: Camera Raw develop re-renders from
   * the float radiance master (`floatTiffBase64`) instead of the
   * 8-bit source PNG, so HDR headroom survives every re-edit.
   */
  rawFloatSource?: boolean | undefined;
  rawSettings?: RawSettings | undefined;
  rawMasks?: RawMask[] | undefined;
  groupId?: string | null | undefined;
  groupName?: string | undefined;
  locked?: boolean | undefined;
  colorLabel?: string | null | undefined;
}
export interface ImageSelection {
  kind: 'rect' | 'ellipse' | 'polygon' | 'mask';
  x: number;
  y: number;
  width: number;
  height: number;
  /** Raw per-pixel alpha (width*height bytes, base64) for AI mask selections (slice 8). */
  maskAlphaBase64?: string | undefined;
  points?: { x: number; y: number }[] | undefined;
  inverted?: boolean | undefined;
  feather?: number | undefined;
}
export interface ImageDocument {
  id: string;
  name: string;
  width: number;
  height: number;
  layers: ImageLayer[];
  updatedAt: string;
  resolution?: number | undefined;
  selection?: ImageSelection | null | undefined;
  comps?:
    | {
        id: string;
        name: string;
        state: Record<string, { visible: boolean; opacity: number }>;
      }[]
    | undefined;
  /** Colour + print state (slice 5). Absent = RGB / 8-bit / sRGB. */
  colorMode?: ColorMode | undefined;
  bitDepth?: BitDepth | undefined;
  profile?: WorkingProfile | undefined;
  /** Embedded ICC profile name preserved on open (PLAN 27); the
   * declared `profile` is the recognised space it names, when any. */
  embeddedProfileName?: string | undefined;
  proof?: ProofSetup | null | undefined;
  indexedPalette?: { r: number; g: number; b: number }[] | undefined;
  duotoneInks?: DuotoneInk[] | undefined;
  /** Saved work paths (slice 6). */
  paths?: WorkPath[] | undefined;
  /** Camera Raw presets + snapshots (slice 7). */
  rawPresets?: RawPreset[] | undefined;
  rawSnapshots?:
    | { id: string; name: string; settings: RawSettings; masks: RawMask[] }[]
    | undefined;
  /** AI provenance chain + prompt history (slice 8). */
  provenance?: ProvenanceRecord[] | undefined;
  aiPromptHistory?: string[] | undefined;
  /** Analysis + measurement state (slice 9). */
  measurementScale?: MeasurementScale | null | undefined;
  colorSamplers?: ColorSampler[] | undefined;
  countGroups?: CountGroup[] | undefined;
  measurements?: MeasurementEntry[] | undefined;
  /** History options + snapshots + edit log (slice 9). */
  historyOptions?: HistoryOptions | undefined;
  snapshots?: ImageSnapshot[] | undefined;
  editLog?: { at: string; action: string }[] | undefined;
  /** Frame/video timeline + variables/data sets (slice 10). */
  timeline?: ImageTimeline | undefined;
  variables?: ImageVariable[] | undefined;
  dataSets?: DataSet[] | undefined;
  /** Actions/batch/scripts/plugins state (slice 11). */
  automation?: AutomationState | undefined;
  /** Screen-reader description (slice 14, §25). */
  altText?: string | null | undefined;
  /** Scripting object model state (slice 22, §37). */
  guides?: { id: string; orientation: 'horizontal' | 'vertical'; position: number }[] | undefined;
  artboards?:
    | { id: string; name: string; x: number; y: number; width: number; height: number }[]
    | undefined;
  /** Saved alpha channels (raw per-pixel alpha, base64). */
  channels?:
    | { id: string; name: string; width: number; height: number; alphaBase64: string }[]
    | undefined;
  metadata?:
    | {
        title?: string | undefined;
        author?: string | undefined;
        copyright?: string | undefined;
        description?: string | undefined;
        keywords?: string[] | undefined;
      }
    | undefined;
}

/** History snapshot (slice 9): full document, merged composite, or one
 * layer, restorable and usable as the history-brush source. */
export interface ImageSnapshot {
  id: string;
  name: string;
  kind: 'full' | 'merged' | 'layer';
  createdAt: string;
  width: number;
  height: number;
  layers: ImageLayer[];
  selection?: ImageSelection | null | undefined;
}
export const newId = () => crypto.randomUUID();
export const blankPng = async (w: number, h: number, rgba = { r: 0, g: 0, b: 0, alpha: 0 }) =>
  (
    await sharp({ create: { width: w, height: h, channels: 4, background: rgba } })
      .png()
      .toBuffer()
  ).toString('base64');

export async function createDocument(
  name: string,
  width: number,
  height: number,
  options: {
    background?: 'white' | 'black' | 'transparent' | 'color';
    backgroundColor?: { r: number; g: number; b: number };
    resolution?: number;
  } = {},
): Promise<ImageDocument> {
  const bg =
    options.background === 'transparent'
      ? { r: 0, g: 0, b: 0, alpha: 0 }
      : options.background === 'black'
        ? { r: 0, g: 0, b: 0, alpha: 1 }
        : options.background === 'color' && options.backgroundColor
          ? { ...options.backgroundColor, alpha: 1 }
          : { r: 255, g: 255, b: 255, alpha: 1 };
  return {
    id: newId(),
    name,
    width,
    height,
    resolution: options.resolution ?? 72,
    selection: null,
    updatedAt: new Date().toISOString(),
    layers: [
      {
        id: newId(),
        name: 'Background',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        pngBase64: await blankPng(width, height, bg),
      },
      {
        id: newId(),
        name: 'Layer 1',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        pngBase64: await blankPng(width, height),
      },
    ],
  };
}
export async function blankLayer(doc: ImageDocument, name: string): Promise<ImageLayer> {
  return {
    id: newId(),
    name,
    visible: true,
    opacity: 1,
    blendMode: 'normal',
    pngBase64: await blankPng(doc.width, doc.height),
  };
}

/** Custom brush engine: round soft/hard dabs along stroke samples, alpha-over or erase. */
export async function applyBrushStroke(
  layer: ImageLayer,
  doc: ImageDocument,
  stroke: {
    points: { x: number; y: number }[];
    size: number;
    hardness: number;
    color: { r: number; g: number; b: number };
    opacity: number;
    erase?: boolean;
    target?: 'layer' | 'mask';
  },
): Promise<ImageLayer> {
  const paintingMask = stroke.target === 'mask' && !!layer.maskPngBase64;
  const pixels = paintingMask ? null : await loadLayerPixels(layer);
  const maskRaw = paintingMask
    ? await sharp(Buffer.from(layer.maskPngBase64!, 'base64'))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
    : null;
  if (!pixels && !maskRaw) throw new Error('Brush target has no pixels to paint.');
  const data = pixels ? pixels.data : (maskRaw as NonNullable<typeof maskRaw>).data;
  const info = pixels
    ? { width: pixels.width, height: pixels.height }
    : (maskRaw as NonNullable<typeof maskRaw>).info;
  const radius = Math.max(0.5, stroke.size / 2);
  // 8-bit/mask writes round as before; float masters keep precision.
  const quantize = pixels?.float ? (value: number) => value : Math.round;
  const dab = (cx: number, cy: number) => {
    const x0 = Math.max(0, Math.floor(cx - radius)),
      x1 = Math.min(info.width - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius)),
      y1 = Math.min(info.height - 1, Math.ceil(cy + radius));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy) / radius;
        if (d > 1) continue;
        const falloff =
          d <= stroke.hardness
            ? 1
            : 1 - (d - stroke.hardness) / Math.max(0.01, 1 - stroke.hardness);
        const a = falloff * stroke.opacity * selectionAlpha(doc.selection, x, y);
        const i = (y * info.width + x) * 4;
        if (paintingMask) {
          const value = stroke.erase
            ? 0
            : Math.round(0.299 * stroke.color.r + 0.587 * stroke.color.g + 0.114 * stroke.color.b);
          for (let c = 0; c < 3; c++) data[i + c] = Math.round(data[i + c]! * (1 - a) + value * a);
          data[i + 3] = 255;
          continue;
        }
        if (stroke.erase) {
          data[i + 3] = quantize(data[i + 3]! * (1 - a));
          continue;
        }
        const dstA = data[i + 3]! / 255,
          outA = a + dstA * (1 - a);
        if (outA <= 0) continue;
        const mix = (src: number, dst: number) => quantize((src * a + dst * dstA * (1 - a)) / outA);
        data[i] = mix(stroke.color.r, data[i]!);
        data[i + 1] = mix(stroke.color.g, data[i + 1]!);
        data[i + 2] = mix(stroke.color.b, data[i + 2]!);
        data[i + 3] = quantize(outA * 255);
      }
  };
  let prev = stroke.points[0];
  if (prev) dab(prev.x, prev.y);
  for (const p of stroke.points.slice(1)) {
    const dist = Math.hypot(p.x - prev!.x, p.y - prev!.y);
    const steps = Math.max(1, Math.floor(dist / Math.max(1, radius * 0.25)));
    for (let s = 1; s <= steps; s++)
      dab(prev!.x + ((p.x - prev!.x) * s) / steps, prev!.y + ((p.y - prev!.y) * s) / steps);
    prev = p;
  }
  if (paintingMask) {
    const png = await sharp(data as Buffer, {
      raw: { width: info.width, height: info.height, channels: 4 },
    })
      .png()
      .toBuffer();
    return { ...layer, maskPngBase64: png.toString('base64') };
  }
  if (!pixels) throw new Error('Brush target has no pixels to paint.');
  return { ...layer, ...(await pixels.commit(data)) };
}

export const BLEND_MODES: BlendMode[] = [
  'normal',
  'dissolve',
  'darken',
  'multiply',
  'color-burn',
  'linear-burn',
  'darker-color',
  'lighten',
  'screen',
  'color-dodge',
  'linear-dodge',
  'lighter-color',
  'overlay',
  'soft-light',
  'hard-light',
  'vivid-light',
  'linear-light',
  'pin-light',
  'hard-mix',
  'difference',
  'exclusion',
  'subtract',
  'divide',
  'hue',
  'saturation',
  'color',
  'luminosity',
  'behind',
  'clear',
];
export const toBlend = (m?: string): BlendMode =>
  BLEND_MODES.includes(m as BlendMode) ? (m as BlendMode) : 'normal';

export async function openPsd(name: string, buffer: Buffer): Promise<ImageDocument> {
  ensureAgPsdCanvas();
  const psd = readPsd(buffer, { skipThumbnail: true, useImageData: true });
  const layers: ImageLayer[] = [];
  const walk = async (children: PsdLayer[] | undefined) => {
    for (const child of children ?? []) {
      if (child.children) {
        await walk(child.children);
        continue;
      }
      const canvas = sharp({
        create: {
          width: psd.width,
          height: psd.height,
          channels: 4,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        },
      });
      let pngBase64: string;
      if (child.imageData) {
        const layerPng = await sharp(
          Buffer.from(
            child.imageData.data.buffer,
            child.imageData.data.byteOffset,
            child.imageData.data.byteLength,
          ),
          { raw: { width: child.imageData.width, height: child.imageData.height, channels: 4 } },
        )
          .png()
          .toBuffer();
        pngBase64 = (
          await canvas
            .composite([{ input: layerPng, left: child.left ?? 0, top: child.top ?? 0 }])
            .png()
            .toBuffer()
        ).toString('base64');
      } else pngBase64 = (await canvas.png().toBuffer()).toString('base64');
      layers.push({
        id: newId(),
        name: child.name ?? 'Layer',
        visible: !child.hidden,
        opacity: child.opacity ?? 1,
        blendMode: toBlend(child.blendMode),
        pngBase64,
      });
    }
  };
  await walk(psd.children);
  if (!layers.length && psd.imageData) {
    const png = await sharp(
      Buffer.from(
        psd.imageData.data.buffer,
        psd.imageData.data.byteOffset,
        psd.imageData.data.byteLength,
      ),
      { raw: { width: psd.imageData.width, height: psd.imageData.height, channels: 4 } },
    )
      .png()
      .toBuffer();
    layers.push({
      id: newId(),
      name: 'Background',
      visible: true,
      opacity: 1,
      blendMode: 'normal',
      pngBase64: png.toString('base64'),
    });
  }
  // Honour the embedded ICC profile (image resource 1039): a
  // recognised authored profile declares the document space, any
  // other profile is preserved by name for the assign/convert flow.
  const embedded = extractPsdIcc(new Uint8Array(buffer));
  const embeddedName = embedded ? parseIccProfile(embedded)?.name : null;
  const recognised = embedded ? recognisedIccSpaceId(embedded) : null;
  return {
    id: newId(),
    name,
    width: psd.width,
    height: psd.height,
    layers,
    updatedAt: new Date().toISOString(),
    ...(recognised ? { profile: recognised } : {}),
    ...(embeddedName ? { embeddedProfileName: embeddedName } : {}),
  };
}
