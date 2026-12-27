import { initializeCanvas, type Layer as PsdLayer, readPsd, writePsdBuffer } from 'ag-psd';
import sharp from 'sharp';
import type {
  ColorSampler,
  CountGroup,
  HistoryOptions,
  MeasurementEntry,
  MeasurementScale,
} from '../lib/image-analysis';
import type { AutomationState } from '../lib/image-automation';
import type { DataSet, ImageTimeline, ImageVariable } from '../lib/image-timeline';
import { omitUndefined } from '../lib/omit-undefined';
import type { GenerativeParams, ProvenanceRecord } from './image-ai-types';
import type { BitDepth, ColorMode, DuotoneInk, ProofSetup, WorkingProfile } from './image-color';
import { applyFilterRaw, type SmartFilter } from './image-filters';
import type { RawMask, RawPreset, RawSettings } from './image-raw';
import type { FrameParams, ShapeParams, TextParams, WorkPath } from './image-type-shape';

export type { SmartFilter } from './image-filters';

/** Photoshop slice 1 core: document model, brush engine, PSD, sharp ops.
 * Layers are full-canvas RGBA PNGs in slice 1; tile store replaces the
 * backing store behind this contract (docs/plans/photoshop-editor.md). */
// ag-psd needs an ImageData factory outside the browser; pixels only.
initializeCanvas(
  () => {
    throw new Error('canvas unavailable server-side');
  },
  (width, height) =>
    ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4),
      colorSpace: 'srgb',
    }) as ImageData,
);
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
type RgbLike = { r: number; g: number; b: number };
export interface ImageLayer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  blendMode: BlendMode;
  pngBase64: string;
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
const blankPng = async (w: number, h: number, rgba = { r: 0, g: 0, b: 0, alpha: 0 }) =>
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
  const { data, info } = await sharp(
    Buffer.from(paintingMask ? layer.maskPngBase64! : layer.pngBase64, 'base64'),
  )
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const radius = Math.max(0.5, stroke.size / 2);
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
          data[i + 3] = Math.round(data[i + 3]! * (1 - a));
          continue;
        }
        const dstA = data[i + 3]! / 255,
          outA = a + dstA * (1 - a);
        if (outA <= 0) continue;
        const mix = (src: number, dst: number) =>
          Math.round((src * a + dst * dstA * (1 - a)) / outA);
        data[i] = mix(stroke.color.r, data[i]!);
        data[i + 1] = mix(stroke.color.g, data[i + 1]!);
        data[i + 2] = mix(stroke.color.b, data[i + 2]!);
        data[i + 3] = Math.round(outA * 255);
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
  const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
    .png()
    .toBuffer();
  return paintingMask
    ? { ...layer, maskPngBase64: png.toString('base64') }
    : { ...layer, pngBase64: png.toString('base64') };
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
const toBlend = (m?: string): BlendMode =>
  BLEND_MODES.includes(m as BlendMode) ? (m as BlendMode) : 'normal';

export async function openPsd(name: string, buffer: Buffer): Promise<ImageDocument> {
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
  return {
    id: newId(),
    name,
    width: psd.width,
    height: psd.height,
    layers,
    updatedAt: new Date().toISOString(),
  };
}

export async function savePsd(doc: ImageDocument): Promise<Buffer> {
  const children: PsdLayer[] = [];
  for (const layer of doc.layers) {
    const { data, info } = await sharp(Buffer.from(layer.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    children.push({
      name: layer.name,
      hidden: !layer.visible,
      opacity: layer.opacity,
      blendMode: toBlend(layer.blendMode) as NonNullable<PsdLayer['blendMode']>,
      left: 0,
      top: 0,
      right: info.width,
      bottom: info.height,
      imageData: { width: info.width, height: info.height, data: new Uint8ClampedArray(data) },
    });
  }
  const composite = await exportPng(doc);
  const { data, info } = await sharp(composite)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return writePsdBuffer({
    width: doc.width,
    height: doc.height,
    children,
    imageData: { width: info.width, height: info.height, data: new Uint8ClampedArray(data) },
  });
}

/** Slice 3: non-destructive stack compositor. Sequential raw compositing:
 * adjustment layers transform the accumulated composite below them, fill
 * layers generate pixels from parameters, clipping restricts a layer to
 * the alpha of the nearest unclipped layer below, layer styles render
 * from the layer alpha, fill opacity excludes styles. */
type Raw = { data: Buffer; width: number; height: number };
async function rawPng(pngBase64: string): Promise<Raw> {
  const { data, info } = await sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function blendChannel(mode: BlendMode, b: number, s: number): number {
  switch (mode) {
    case 'multiply':
      return (b * s) / 255;
    case 'screen':
      return 255 - ((255 - b) * (255 - s)) / 255;
    case 'darken':
      return Math.min(b, s);
    case 'lighten':
      return Math.max(b, s);
    case 'color-burn':
      return s <= 0 ? 0 : 255 - Math.min(255, ((255 - b) * 255) / s);
    case 'linear-burn':
      return Math.max(0, b + s - 255);
    case 'color-dodge':
      return s >= 255 ? 255 : Math.min(255, (b * 255) / (255 - s));
    case 'linear-dodge':
      return Math.min(255, b + s);
    case 'overlay':
      return b < 128 ? (2 * b * s) / 255 : 255 - (2 * (255 - b) * (255 - s)) / 255;
    case 'soft-light': {
      // PDF soft-light formula (Photoshop reference), not Pegtop approx.
      const bf = b / 255,
        sf = s / 255;
      const d = bf <= 0.25 ? ((16 * bf - 12) * bf + 4) * bf : Math.sqrt(bf);
      return 255 * (sf <= 0.5 ? bf - (1 - 2 * sf) * bf * (1 - bf) : bf + (2 * sf - 1) * (d - bf));
    }
    case 'hard-light':
      return s < 128 ? (2 * b * s) / 255 : 255 - (2 * (255 - b) * (255 - s)) / 255;
    case 'vivid-light':
      return s < 128
        ? blendChannel('color-burn', b, 2 * s)
        : blendChannel('color-dodge', b, 2 * s - 255);
    case 'linear-light':
      return s < 128
        ? blendChannel('linear-burn', b, 2 * s)
        : blendChannel('linear-dodge', b, 2 * s - 255);
    case 'pin-light':
      return s < 128 ? Math.min(b, 2 * s) : Math.max(b, 2 * s - 255);
    case 'hard-mix':
      return blendChannel('vivid-light', b, s) < 128 ? 0 : 255;
    case 'difference':
      return Math.abs(b - s);
    case 'exclusion':
      return b + s - (2 * b * s) / 255;
    case 'subtract':
      return Math.max(0, b - s);
    case 'divide':
      return s <= 0 ? 255 : Math.min(255, (b * 255) / s);
    default:
      return s;
  }
}
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (!s) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s,
    p = 2 * l - q;
  const f = (t: number) => {
    t = ((t % 1) + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
export function blendPixelMode(mode: BlendMode, dst: number[], src: number[]): number[] {
  if (mode === 'darker-color' || mode === 'lighter-color') {
    const lum = (c: number[]) => 0.299 * c[0]! + 0.587 * c[1]! + 0.114 * c[2]!;
    return (mode === 'darker-color') === lum(src) < lum(dst) ? src : dst;
  }
  if (mode === 'hue' || mode === 'saturation' || mode === 'color' || mode === 'luminosity') {
    const [dh, ds, dl] = rgbToHsl(dst[0]!, dst[1]!, dst[2]!);
    const [sh, ss, sl] = rgbToHsl(src[0]!, src[1]!, src[2]!);
    if (mode === 'hue') return hslToRgb(sh, ds, dl);
    if (mode === 'saturation') return hslToRgb(dh, ss, dl);
    if (mode === 'color') return hslToRgb(sh, ss, dl);
    return hslToRgb(dh, ds, sl);
  }
  return [0, 1, 2].map((c) => blendChannel(mode, dst[c]!, src[c]!));
}

/** Composite src over dst (both doc-sized raw), honouring blend + alpha scale. */
function compositeOver(
  dst: Raw,
  src: Raw,
  mode: BlendMode,
  alphaScale: number,
  clipAlpha?: Buffer,
) {
  for (let i = 0, p = 0; i < dst.data.length; i += 4, p++) {
    let sa = (src.data[i + 3]! / 255) * alphaScale;
    if (clipAlpha) sa *= clipAlpha[p]! / 255;
    if (mode === 'dissolve') {
      // Deterministic hash dither so exports are reproducible.
      const hash = ((p * 2654435761) >>> 0) / 4294967296;
      sa = hash < sa ? 1 : 0;
    }
    if (sa <= 0) continue;
    const da = dst.data[i + 3]! / 255;
    if (mode === 'clear') {
      // Painting/fill only in Photoshop: erase alpha, keep colour.
      dst.data[i + 3] = clamp255(da * (1 - sa) * 255);
      continue;
    }
    if (mode === 'behind') {
      // Paint only where dst is transparent: result is dst over src.
      const outA2 = da + sa * (1 - da);
      if (outA2 <= 0) continue;
      for (let c = 0; c < 3; c++)
        dst.data[i + c] = clamp255(
          (dst.data[i + c]! * da + src.data[i + c]! * sa * (1 - da)) / outA2,
        );
      dst.data[i + 3] = clamp255(outA2 * 255);
      continue;
    }
    const outA = sa + da * (1 - sa);
    const blended = blendPixelMode(
      mode,
      [dst.data[i]!, dst.data[i + 1]!, dst.data[i + 2]!],
      [src.data[i]!, src.data[i + 1]!, src.data[i + 2]!],
    );
    for (let c = 0; c < 3; c++) {
      const srcC = da > 0 ? blended[c]! : src.data[i + c]!;
      dst.data[i + c] = clamp255(
        (srcC * sa + dst.data[i + c]! * da * (1 - sa)) / Math.max(outA, 0.0001),
      );
    }
    dst.data[i + 3] = clamp255(outA * 255);
  }
}

export function applyAdjustmentPixel(
  type: AdjustmentType,
  params: AdjustmentParams,
  r: number,
  g: number,
  b: number,
): [number, number, number] {
  const gray = 0.299 * r + 0.587 * g + 0.114 * b;
  switch (type) {
    case 'invert':
      return [255 - r, 255 - g, 255 - b];
    case 'posterize': {
      const n = Math.max(2, params.levels ?? 4);
      const q = (v: number) => clamp255((Math.round((v / 255) * (n - 1)) / (n - 1)) * 255);
      return [q(r), q(g), q(b)];
    }
    case 'threshold': {
      const v = gray >= (params.threshold ?? 128) ? 255 : 0;
      return [v, v, v];
    }
    case 'black-white': {
      const v = clamp255(gray + (params.brightness ?? 0) * 255);
      const tint = params.color;
      return tint
        ? [clamp255((v + tint.r) / 2), clamp255((v + tint.g) / 2), clamp255((v + tint.b) / 2)]
        : [v, v, v];
    }
    case 'levels': {
      const ib = params.inputBlack ?? 0,
        iw = Math.max(ib + 1, params.inputWhite ?? 255);
      const ob = params.outputBlack ?? 0,
        ow = params.outputWhite ?? 255;
      const gamma = params.gamma ?? 1;
      const f = (v: number) =>
        clamp255(ob + (ow - ob) * Math.max(0, Math.min(1, (v - ib) / (iw - ib))) ** (1 / gamma));
      return [f(r), f(g), f(b)];
    }
    case 'curves': {
      const pts = [
        ...(params.curvePoints ?? [
          { x: 0, y: 0 },
          { x: 255, y: 255 },
        ]),
      ].sort((a, c) => a.x - c.x);
      const f = (v: number) => {
        for (let i = 1; i < pts.length; i++) {
          if (v <= pts[i]!.x) {
            const a = pts[i - 1]!,
              c = pts[i]!;
            const t = c.x === a.x ? 0 : (v - a.x) / (c.x - a.x);
            return clamp255(a.y + (c.y - a.y) * t);
          }
        }
        return clamp255(pts[pts.length - 1]!.y);
      };
      return [f(r), f(g), f(b)];
    }
    case 'exposure': {
      const mul = 2 ** (params.exposure ?? 0);
      const f = (v: number) =>
        clamp255(
          255 * Math.max(0, (v / 255) * mul + (params.offset ?? 0)) ** (1 / (params.gamma ?? 1)),
        );
      return [f(r), f(g), f(b)];
    }
    case 'gradient-map': {
      const a = params.colorA ?? { r: 0, g: 0, b: 0 };
      const c = params.colorB ?? { r: 255, g: 255, b: 255 };
      const t = params.reverse ? 1 - gray / 255 : gray / 255;
      return [
        clamp255(a.r + (c.r - a.r) * t),
        clamp255(a.g + (c.g - a.g) * t),
        clamp255(a.b + (c.b - a.b) * t),
      ];
    }
    case 'photo-filter': {
      const color = params.color ?? { r: 255, g: 160, b: 60 };
      const d = (params.density ?? 0.25) * 0.5;
      return [
        clamp255(r * (1 - d) + color.r * d * (r / 128)),
        clamp255(g * (1 - d) + color.g * d * (g / 128)),
        clamp255(b * (1 - d) + color.b * d * (b / 128)),
      ];
    }
    case 'channel-mixer': {
      const m = params.mixer ?? [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ];
      return [0, 1, 2].map((row) =>
        clamp255(m[row]![0]! * r + m[row]![1]! * g + m[row]![2]! * b),
      ) as [number, number, number];
    }
    case 'color-balance': {
      const shift = (range: number[] | undefined, weight: number) =>
        [0, 1, 2].map((c) => (range?.[c] ?? 0) * weight * 127);
      const sw = Math.max(0, 1 - gray / 128),
        hw = Math.max(0, gray / 128 - 1);
      const mw = 1 - Math.abs(gray / 128 - 1);
      const s = shift(params.shadows, sw),
        m = shift(params.midtones, mw),
        h = shift(params.highlights, hw);
      return [
        clamp255(r + s[0]! + m[0]! + h[0]!),
        clamp255(g + s[1]! + m[1]! + h[1]!),
        clamp255(b + s[2]! + m[2]! + h[2]!),
      ];
    }
    case 'vibrance': {
      const amount = (params.vibrance ?? 0) + (params.saturation ?? 0);
      const max = Math.max(r, g, b),
        avg = (r + g + b) / 3;
      const boost = 1 + amount * (1 - Math.abs(max - avg) / 255);
      return [
        clamp255(avg + (r - avg) * boost),
        clamp255(avg + (g - avg) * boost),
        clamp255(avg + (b - avg) * boost),
      ];
    }
    case 'hue-saturation': {
      const [h, s, l] = rgbToHsl(r, g, b);
      const out = hslToRgb(
        h + (params.hue ?? 0) / 360,
        Math.max(0, Math.min(1, s * (1 + (params.saturation ?? 0)))),
        Math.max(0, Math.min(1, l + (params.lightness ?? 0))),
      );
      return [clamp255(out[0]), clamp255(out[1]), clamp255(out[2])];
    }
    case 'desaturate': {
      const v = clamp255((Math.max(r, g, b) + Math.min(r, g, b)) / 2);
      return [v, v, v];
    }
    case 'color-lookup': {
      const grade = params.lutGrade ?? 'identity';
      const t = (params.density ?? 1) as number;
      const graded: [number, number, number] =
        grade === 'warm'
          ? [clamp255(r * 1.08 + 8), g, clamp255(b * 0.88)]
          : grade === 'cool'
            ? [clamp255(r * 0.9), g, clamp255(b * 1.1 + 8)]
            : grade === 'mono'
              ? [clamp255(gray), clamp255(gray), clamp255(gray)]
              : grade === 'contrast'
                ? ([r, g, b].map((v) => clamp255((v - 128) * 1.25 + 128)) as [
                    number,
                    number,
                    number,
                  ])
                : [r, g, b];
      return graded.map((v, c) =>
        clamp255([r, g, b][c]! + (v - [r, g, b][c]!) * Math.max(0, Math.min(1, t))),
      ) as [number, number, number];
    }
    case 'selective-color': {
      const cmyk = params.selectiveCmyk ?? [0, 0, 0, 0];
      const [h, s2, l] = rgbToHsl(r, g, b);
      const ranges: Record<string, number> = {
        reds: 0,
        yellows: 1 / 6,
        greens: 1 / 3,
        cyans: 0.5,
        blues: 2 / 3,
        magentas: 5 / 6,
      };
      const range = params.selectiveRange ?? 'reds';
      let weight: number;
      if (range === 'whites') weight = Math.max(0, (l - 0.75) * 4);
      else if (range === 'blacks') weight = Math.max(0, (0.25 - l) * 4);
      else if (range === 'neutrals') weight = 1 - Math.abs(l - 0.5) * 2;
      else {
        const d = Math.min(Math.abs(h - ranges[range]!), 1 - Math.abs(h - ranges[range]!));
        weight = Math.max(0, 1 - d * 6) * Math.min(1, s2 * 2);
      }
      const rel = params.selectiveRelative ?? true;
      const adj = (v: number, amt: number) =>
        clamp255(rel ? v + (255 - v) * amt * weight : v + 255 * amt * weight);
      const k = (cmyk[3] ?? 0) * weight;
      return [
        clamp255(adj(r, -(cmyk[0] ?? 0)) * (1 - Math.max(0, k))),
        clamp255(adj(g, -(cmyk[1] ?? 0)) * (1 - Math.max(0, k))),
        clamp255(adj(b, -(cmyk[2] ?? 0)) * (1 - Math.max(0, k))),
      ];
    }
    case 'shadows-highlights': {
      const sh = (params.shadowAmount ?? 0.35) * Math.max(0, 1 - gray / 128) ** 2;
      const hi = (params.highlightAmount ?? 0.35) * Math.max(0, gray / 128 - 1) ** 2;
      const f = (v: number) => clamp255(v + (255 - v) * sh - v * hi);
      return [f(r), f(g), f(b)];
    }
    case 'hdr-toning': {
      const amount = params.density ?? 0.5;
      const detail = params.vibrance ?? 0.5;
      const local = gray + (gray - 128) * detail * 0.5;
      const tone = 255 / (1 + Math.exp(-(local - 128) / 64));
      const mixv = (v: number) => clamp255(v + (tone * (v / Math.max(gray, 1)) - v) * amount);
      return [mixv(r), mixv(g), mixv(b)];
    }
    case 'match-color': {
      const mean = params.matchMean ?? [128, 128, 128];
      const std = params.matchStd ?? [64, 64, 64];
      const srcMean = params.color
        ? [params.color.r, params.color.g, params.color.b]
        : [128, 128, 128];
      const fade = params.density ?? 0;
      return [r, g, b].map((v, c) => {
        const matched = mean[c]! + (v - srcMean[c]!) * (std[c]! / 64);
        return clamp255(v + (matched - v) * (1 - Math.max(0, Math.min(1, fade))));
      }) as [number, number, number];
    }
    case 'replace-color': {
      const from = params.replaceFrom ?? { r: 255, g: 0, b: 0 };
      const to = params.replaceTo ?? { r: 0, g: 0, b: 255 };
      const fuzz = Math.max(1, params.fuzziness ?? 40);
      const dist = Math.hypot(r - from.r, g - from.g, b - from.b);
      const w = Math.max(0, 1 - dist / (fuzz * 2));
      const lumRatio = gray / Math.max(1, 0.299 * from.r + 0.587 * from.g + 0.114 * from.b);
      return [
        clamp255(r + (Math.min(255, to.r * lumRatio) - r) * w),
        clamp255(g + (Math.min(255, to.g * lumRatio) - g) * w),
        clamp255(b + (Math.min(255, to.b * lumRatio) - b) * w),
      ];
    }
    case 'equalize': {
      const cdf = params.equalizeCdf;
      if (!cdf || cdf.length < 2) return [r, g, b];
      const f = (v: number) =>
        clamp255(
          (cdf[Math.min(cdf.length - 1, Math.round((v / 255) * (cdf.length - 1)))] ?? v / 255) *
            255,
        );
      return [f(r), f(g), f(b)];
    }
    case 'variations': {
      const amt = (params.density ?? 0.25) * 64;
      const [h, s2, l] = rgbToHsl(r, g, b);
      switch (params.variation ?? 'lighter') {
        case 'more-red':
          return [clamp255(r + amt), clamp255(g - amt / 2), clamp255(b - amt / 2)];
        case 'more-green':
          return [clamp255(r - amt / 2), clamp255(g + amt), clamp255(b - amt / 2)];
        case 'more-blue':
          return [clamp255(r - amt / 2), clamp255(g - amt / 2), clamp255(b + amt)];
        case 'more-cyan':
          return [clamp255(r - amt), clamp255(g + amt / 2), clamp255(b + amt / 2)];
        case 'more-magenta':
          return [clamp255(r + amt / 2), clamp255(g - amt), clamp255(b + amt / 2)];
        case 'more-yellow':
          return [clamp255(r + amt / 2), clamp255(g + amt / 2), clamp255(b - amt)];
        case 'darker':
          return [clamp255(r - amt), clamp255(g - amt), clamp255(b - amt)];
        case 'more-saturated': {
          const o = hslToRgb(h, Math.min(1, s2 + 0.2), l);
          return [clamp255(o[0]), clamp255(o[1]), clamp255(o[2])];
        }
        case 'less-saturated': {
          const o = hslToRgb(h, Math.max(0, s2 - 0.2), l);
          return [clamp255(o[0]), clamp255(o[1]), clamp255(o[2])];
        }
        default:
          return [clamp255(r + amt), clamp255(g + amt), clamp255(b + amt)];
      }
    }
    default: {
      // brightness-contrast
      const brightness = (params.brightness ?? 0) * 255;
      const contrast = params.contrast ?? 0;
      const factor = (259 * (contrast * 255 + 255)) / (255 * (259 - contrast * 255));
      const f = (v: number) => clamp255(factor * (v + brightness - 128) + 128);
      return [f(r), f(g), f(b)];
    }
  }
}

export const ADJUSTMENT_TYPES: AdjustmentType[] = [
  'brightness-contrast',
  'levels',
  'curves',
  'exposure',
  'vibrance',
  'hue-saturation',
  'color-balance',
  'black-white',
  'photo-filter',
  'channel-mixer',
  'color-lookup',
  'invert',
  'posterize',
  'threshold',
  'gradient-map',
  'selective-color',
  'shadows-highlights',
  'hdr-toning',
  'desaturate',
  'match-color',
  'replace-color',
  'equalize',
  'variations',
];

/** Single-pixel composite for verification matrices (§34): src over dst. */
export function compositePixel(
  mode: BlendMode,
  dst: [number, number, number, number],
  src: [number, number, number, number],
  alphaScale = 1,
): [number, number, number, number] {
  const raw: Raw = { data: Buffer.from(dst), width: 1, height: 1 };
  compositeOver(raw, { data: Buffer.from(src), width: 1, height: 1 }, mode, alphaScale);
  return [raw.data[0]!, raw.data[1]!, raw.data[2]!, raw.data[3]!];
}

async function blurredSilhouette(
  alpha: Buffer,
  width: number,
  height: number,
  color: RgbLike,
  dx: number,
  dy: number,
  blur: number,
  spread = 0,
): Promise<Raw> {
  const data = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sx = x - dx,
        sy = y - dy;
      let a = 0;
      const r = Math.max(0, Math.round(spread));
      for (let oy = -r; oy <= r; oy++)
        for (let ox = -r; ox <= r; ox++) {
          const px = sx + ox,
            py = sy + oy;
          if (px >= 0 && py >= 0 && px < width && py < height)
            a = Math.max(a, alpha[py * width + px]!);
        }
      const i = (y * width + x) * 4;
      data[i] = color.r;
      data[i + 1] = color.g;
      data[i + 2] = color.b;
      data[i + 3] = a;
    }
  if (blur > 0.3) {
    const blurred = await sharp(data, { raw: { width, height, channels: 4 } })
      .blur(Math.min(100, blur))
      .ensureAlpha()
      .raw()
      .toBuffer();
    return { data: blurred, width, height };
  }
  return { data, width, height };
}

async function renderLayerWithStyles(
  doc: ImageDocument,
  layer: ImageLayer,
  clipAlpha?: Buffer,
): Promise<Raw> {
  const width = doc.width,
    height = doc.height;
  const out: Raw = { data: Buffer.alloc(width * height * 4), width, height };
  let pixels: Raw;
  if (layer.kind === 'fill' && layer.fill) {
    const data = Buffer.alloc(width * height * 4);
    const angle = ((layer.fill.angle ?? 0) * Math.PI) / 180;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const extent = Math.abs(width * dx) + Math.abs(height * dy) || 1;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        let color = layer.fill.color;
        if (layer.fill.type === 'gradient' && layer.fill.colorB) {
          let t =
            layer.fill.style === 'radial'
              ? Math.hypot(x - width / 2, y - height / 2) / (Math.max(width, height) / 2)
              : (x * dx + y * dy) / extent;
          t = Math.max(0, Math.min(1, layer.fill.reverse ? 1 - t : t));
          color = {
            r: clamp255(layer.fill.color.r + (layer.fill.colorB.r - layer.fill.color.r) * t),
            g: clamp255(layer.fill.color.g + (layer.fill.colorB.g - layer.fill.color.g) * t),
            b: clamp255(layer.fill.color.b + (layer.fill.colorB.b - layer.fill.color.b) * t),
          };
        }
        data[i] = color.r;
        data[i + 1] = color.g;
        data[i + 2] = color.b;
        data[i + 3] = 255;
      }
    pixels = { data, width, height };
  } else {
    pixels = await rawPng(layer.pngBase64);
  }
  // Smart filters run on the layer pixels before mask/styles (slice 4).
  for (const smartFilter of layer.smartFilters ?? []) {
    if (!smartFilter.enabled) continue;
    pixels = {
      ...pixels,
      data: applyFilterRaw(
        pixels.data,
        width,
        height,
        smartFilter.filter,
        smartFilter.params,
        null,
        smartFilter.opacity,
      ),
    };
  }
  // Mask multiplies layer alpha (styles follow masked alpha, Photoshop default).
  if (layer.maskPngBase64 && layer.maskEnabled !== false) {
    const mask = await rawPng(layer.maskPngBase64);
    for (let i = 0; i < pixels.data.length; i += 4)
      pixels.data[i + 3] = Math.round((pixels.data[i + 3]! * mask.data[i]!) / 255);
  }
  const alpha = Buffer.alloc(width * height);
  for (let p = 0; p < width * height; p++) alpha[p] = pixels.data[p * 4 + 3]!;
  const styles = layer.styles;
  const offset = (angleDeg: number, distance: number) => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { dx: Math.round(Math.cos(rad) * distance), dy: Math.round(Math.sin(rad) * distance) };
  };
  if (styles?.dropShadow?.enabled) {
    const s = styles.dropShadow;
    const { dx, dy } = offset(s.angle, s.distance);
    compositeOver(
      out,
      await blurredSilhouette(alpha, width, height, s.color, dx, dy, s.size / 2, s.spread),
      'normal',
      s.opacity * layer.opacity,
      clipAlpha,
    );
  }
  if (styles?.outerGlow?.enabled) {
    const s = styles.outerGlow;
    compositeOver(
      out,
      await blurredSilhouette(alpha, width, height, s.color, 0, 0, s.size / 2, s.spread),
      'screen',
      s.opacity * layer.opacity,
      clipAlpha,
    );
  }
  if (styles?.stroke?.enabled && styles.stroke.position !== 'inside') {
    const s = styles.stroke;
    const ring = await blurredSilhouette(alpha, width, height, s.color, 0, 0, 0, s.size);
    for (let p = 0; p < width * height; p++)
      if (s.position === 'outside')
        ring.data[p * 4 + 3] = Math.max(0, ring.data[p * 4 + 3]! - alpha[p]!);
    compositeOver(out, ring, 'normal', s.opacity * layer.opacity, clipAlpha);
  }
  // Layer pixels at fill opacity; styles above/below use full opacity.
  compositeOver(out, pixels, 'normal', layer.opacity * (layer.fillOpacity ?? 1), clipAlpha);
  if (styles?.colorOverlay?.enabled) {
    const s = styles.colorOverlay;
    const overlay = await blurredSilhouette(alpha, width, height, s.color, 0, 0, 0);
    compositeOver(out, overlay, s.blendMode ?? 'normal', s.opacity * layer.opacity, clipAlpha);
  }
  if (styles?.gradientOverlay?.enabled) {
    const s = styles.gradientOverlay;
    const data = Buffer.alloc(width * height * 4);
    const angle = (s.angle * Math.PI) / 180;
    const extent = Math.abs(width * Math.cos(angle)) + Math.abs(height * Math.sin(angle)) || 1;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        let t =
          s.style === 'radial'
            ? Math.hypot(x - width / 2, y - height / 2) / (Math.max(width, height) / 2)
            : (x * Math.cos(angle) + y * Math.sin(angle)) / extent;
        t = Math.max(0, Math.min(1, s.reverse ? 1 - t : t));
        data[i] = clamp255(s.colorA.r + (s.colorB.r - s.colorA.r) * t);
        data[i + 1] = clamp255(s.colorA.g + (s.colorB.g - s.colorA.g) * t);
        data[i + 2] = clamp255(s.colorA.b + (s.colorB.b - s.colorA.b) * t);
        data[i + 3] = alpha[y * width + x]!;
      }
    compositeOver(out, { data, width, height }, 'normal', s.opacity * layer.opacity, clipAlpha);
  }
  if (styles?.innerShadow?.enabled) {
    const s = styles.innerShadow;
    const { dx, dy } = offset(s.angle, s.distance);
    const shadow = await blurredSilhouette(alpha, width, height, s.color, dx, dy, s.size / 2);
    for (let p = 0; p < width * height; p++)
      shadow.data[p * 4 + 3] = Math.min(
        alpha[p]!,
        Math.max(0, alpha[p]! - shadow.data[p * 4 + 3]! + 0)
          ? alpha[p]! - Math.min(alpha[p]!, shadow.data[p * 4 + 3]!)
          : 0,
      );
    compositeOver(out, shadow, 'multiply', s.opacity * layer.opacity, clipAlpha);
  }
  if (styles?.innerGlow?.enabled) {
    const s = styles.innerGlow;
    const glow = await blurredSilhouette(alpha, width, height, s.color, 0, 0, s.size / 2);
    for (let p = 0; p < width * height; p++)
      glow.data[p * 4 + 3] = Math.max(0, alpha[p]! - glow.data[p * 4 + 3]!);
    compositeOver(out, glow, 'screen', s.opacity * layer.opacity, clipAlpha);
  }
  if (styles?.satin?.enabled) {
    const s = styles.satin;
    const { dx, dy } = offset(s.angle, s.distance);
    const a1 = await blurredSilhouette(alpha, width, height, s.color, dx, dy, s.size / 2);
    const a2 = await blurredSilhouette(alpha, width, height, s.color, -dx, -dy, s.size / 2);
    for (let p = 0; p < width * height; p++) {
      const v = Math.abs(a1.data[p * 4 + 3]! - a2.data[p * 4 + 3]!);
      a1.data[p * 4 + 3] = Math.min(alpha[p]!, s.invert ? 255 - v : v);
    }
    compositeOver(out, a1, 'multiply', s.opacity * layer.opacity, clipAlpha);
  }
  if (styles?.bevel?.enabled) {
    const s = styles.bevel;
    const { dx, dy } = offset(s.angle, Math.max(1, s.size / 2));
    const hi = await blurredSilhouette(
      alpha,
      width,
      height,
      { r: 255, g: 255, b: 255 },
      dx,
      dy,
      s.size / 2,
    );
    const lo = await blurredSilhouette(
      alpha,
      width,
      height,
      { r: 0, g: 0, b: 0 },
      -dx,
      -dy,
      s.size / 2,
    );
    for (let p = 0; p < width * height; p++) {
      hi.data[p * 4 + 3] = Math.max(0, alpha[p]! - hi.data[p * 4 + 3]!);
      lo.data[p * 4 + 3] = Math.max(0, alpha[p]! - lo.data[p * 4 + 3]!);
    }
    compositeOver(
      out,
      hi,
      'screen',
      s.highlightOpacity * layer.opacity * Math.min(1, s.depth),
      clipAlpha,
    );
    compositeOver(
      out,
      lo,
      'multiply',
      s.shadowOpacity * layer.opacity * Math.min(1, s.depth),
      clipAlpha,
    );
  }
  if (styles?.stroke?.enabled && styles.stroke.position === 'inside') {
    const s = styles.stroke;
    const inner = await blurredSilhouette(alpha, width, height, s.color, 0, 0, 0, 0);
    const shrunk = await blurredSilhouette(alpha, width, height, s.color, 0, 0, s.size / 2);
    for (let p = 0; p < width * height; p++)
      inner.data[p * 4 + 3] = Math.max(0, alpha[p]! - shrunk.data[p * 4 + 3]!);
    compositeOver(out, inner, 'normal', s.opacity * layer.opacity, clipAlpha);
  }
  return out;
}

export async function compositeRaw(doc: ImageDocument): Promise<Raw> {
  const out: Raw = {
    data: Buffer.alloc(doc.width * doc.height * 4),
    width: doc.width,
    height: doc.height,
  };
  let clipBaseAlpha: Buffer | undefined;
  for (const layer of doc.layers) {
    if (!layer.visible) continue;
    const clip = layer.clipped ? clipBaseAlpha : undefined;
    if (layer.kind === 'adjustment' && layer.adjustment) {
      let mask: Raw | undefined;
      if (layer.maskPngBase64 && layer.maskEnabled !== false)
        mask = await rawPng(layer.maskPngBase64);
      for (let p = 0, i = 0; i < out.data.length; i += 4, p++) {
        if (!out.data[i + 3]) continue;
        let a = layer.opacity;
        if (mask) a *= mask.data[i]! / 255;
        if (clip) a *= clip[p]! / 255;
        if (a <= 0) continue;
        const [r, g, b] = applyAdjustmentPixel(
          layer.adjustment.type,
          layer.adjustment.params,
          out.data[i]!,
          out.data[i + 1]!,
          out.data[i + 2]!,
        );
        out.data[i] = clamp255(out.data[i]! * (1 - a) + r * a);
        out.data[i + 1] = clamp255(out.data[i + 1]! * (1 - a) + g * a);
        out.data[i + 2] = clamp255(out.data[i + 2]! * (1 - a) + b * a);
      }
      continue;
    }
    const rendered = await renderLayerWithStyles(doc, layer, clip);
    compositeOver(out, rendered, layer.blendMode, 1);
    if (!layer.clipped) {
      // Nearest unclipped layer becomes the clipping base for layers above.
      const base = await rawPng(layer.pngBase64);
      clipBaseAlpha = Buffer.alloc(doc.width * doc.height);
      for (let p = 0; p < clipBaseAlpha.length; p++)
        clipBaseAlpha[p] = layer.kind === 'fill' ? 255 : base.data[p * 4 + 3]!;
      if (layer.maskPngBase64 && layer.maskEnabled !== false) {
        const mask = await rawPng(layer.maskPngBase64);
        for (let p = 0; p < clipBaseAlpha.length; p++)
          clipBaseAlpha[p] = Math.round((clipBaseAlpha[p]! * mask.data[p * 4]!) / 255);
      }
    }
  }
  return out;
}

/** Server composite/export of record (all blend modes, adjustment/fill
 * layers, clipping, styles, fill opacity). */
export async function exportPng(doc: ImageDocument): Promise<Buffer> {
  const raw = await compositeRaw(doc);
  return sharp(raw.data, { raw: { width: raw.width, height: raw.height, channels: 4 } })
    .png()
    .toBuffer();
}

export async function adjustmentLayer(
  doc: ImageDocument,
  type: AdjustmentType,
  params: AdjustmentParams,
): Promise<ImageLayer> {
  return omitUndefined({
    id: newId(),
    name: type.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    visible: true,
    opacity: 1,
    blendMode: 'normal' as const,
    kind: 'adjustment' as const,
    adjustment: { type, params },
    pngBase64: await blankPng(doc.width, doc.height),
    maskEnabled: true,
    maskPngBase64: (
      await addLayerMask(
        {
          id: '',
          name: '',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: await blankPng(doc.width, doc.height),
        },
        { ...doc, selection: doc.selection ?? null },
        doc.selection ? 'selection' : 'reveal',
      )
    ).maskPngBase64,
  });
}
export async function fillLayerFromParams(
  doc: ImageDocument,
  fill: NonNullable<ImageLayer['fill']>,
): Promise<ImageLayer> {
  return omitUndefined({
    id: newId(),
    name: fill.type === 'solid' ? 'Color Fill' : 'Gradient Fill',
    visible: true,
    opacity: 1,
    blendMode: 'normal' as const,
    kind: 'fill' as const,
    fill,
    pngBase64: await blankPng(doc.width, doc.height),
    maskEnabled: true,
    maskPngBase64: (
      await addLayerMask(
        {
          id: '',
          name: '',
          visible: true,
          opacity: 1,
          blendMode: 'normal',
          pngBase64: await blankPng(doc.width, doc.height),
        },
        doc,
        'reveal',
      )
    ).maskPngBase64,
  });
}
/** Free-transform layer content (translate/scale/rotate/flip) server-side. */
export async function transformLayer(
  layer: ImageLayer,
  doc: ImageDocument,
  t: {
    dx?: number | undefined;
    dy?: number | undefined;
    scaleX?: number | undefined;
    scaleY?: number | undefined;
    rotate?: number | undefined;
    flipH?: boolean;
    flipV?: boolean;
  },
): Promise<ImageLayer> {
  const apply = async (pngBase64: string) => {
    let img = sharp(Buffer.from(pngBase64, 'base64'));
    if (t.flipH) img = img.flop();
    if (t.flipV) img = img.flip();
    const sx = t.scaleX ?? 1,
      sy = t.scaleY ?? 1;
    const rad = ((t.rotate ?? 0) * Math.PI) / 180;
    const cos = Math.cos(rad),
      sin = Math.sin(rad);
    // Affine about centre, then translate: sharp affine maps output->input
    // via matrix + offset; use forward-equivalent inverse.
    const a = cos * sx,
      b = -sin * sy,
      c = sin * sx,
      d = cos * sy;
    const det = a * d - b * c || 1;
    const ia = d / det,
      ib = -b / det,
      ic = -c / det,
      idd = a / det;
    const cx = doc.width / 2,
      cy = doc.height / 2;
    const ox = cx - (ia * (cx - (t.dx ?? 0)) + ib * (cy - (t.dy ?? 0)));
    const oy = cy - (ic * (cx - (t.dx ?? 0)) + idd * (cy - (t.dy ?? 0)));
    const buf = await img
      .affine([ia, ib, ic, idd], { background: { r: 0, g: 0, b: 0, alpha: 0 }, idx: ox, idy: oy })
      .png()
      .toBuffer();
    // Affine may change canvas size; normalise back to document size.
    const meta = await sharp(buf).metadata();
    if (meta.width === doc.width && meta.height === doc.height) return buf.toString('base64');
    const canvas = sharp({
      create: {
        width: doc.width,
        height: doc.height,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    });
    const left = Math.round((doc.width - (meta.width ?? doc.width)) / 2);
    const top = Math.round((doc.height - (meta.height ?? doc.height)) / 2);
    const input = await sharp(buf)
      .extract({
        left: Math.max(0, -left),
        top: Math.max(0, -top),
        width: Math.min(meta.width ?? doc.width, doc.width - Math.max(0, left)),
        height: Math.min(meta.height ?? doc.height, doc.height - Math.max(0, top)),
      })
      .png()
      .toBuffer();
    return (
      await canvas
        .composite([{ input, left: Math.max(0, left), top: Math.max(0, top) }])
        .png()
        .toBuffer()
    ).toString('base64');
  };
  return omitUndefined({
    ...layer,
    pngBase64: await apply(layer.pngBase64),
    maskPngBase64: layer.maskPngBase64 ? await apply(layer.maskPngBase64) : layer.maskPngBase64,
  });
}
export function convertToSmartObject(layer: ImageLayer): ImageLayer {
  return { ...layer, kind: 'smart', smartSourcePngBase64: layer.pngBase64, name: layer.name };
}
export function rasterizeLayer(layer: ImageLayer): ImageLayer {
  return omitUndefined({
    ...layer,
    kind: 'raster' as const,
    adjustment: undefined,
    fill: undefined,
    smartSourcePngBase64: undefined,
    smartFilters: undefined,
    styles: undefined,
    text: undefined,
    shape: undefined,
    frame: undefined,
  });
}

export async function importImage(name: string, buffer: Buffer): Promise<ImageDocument> {
  const meta = await sharp(buffer).metadata();
  const width = meta.width ?? 1,
    height = meta.height ?? 1;
  const png = await sharp(buffer).ensureAlpha().png().toBuffer();
  return {
    id: newId(),
    name,
    width,
    height,
    updatedAt: new Date().toISOString(),
    layers: [
      {
        id: newId(),
        name: 'Background',
        visible: true,
        opacity: 1,
        blendMode: 'normal',
        pngBase64: png.toString('base64'),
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

/** Slice 2: selections, masks, fill/gradient, eyedropper, geometry,
 * adjustments, layer ops, multi-format export. All server-side. */
export function selectionAlpha(
  sel: ImageSelection | null | undefined,
  x: number,
  y: number,
): number {
  if (!sel) return 1;
  if (sel.kind === 'mask') {
    if (!sel.maskAlphaBase64 || x < 0 || y < 0 || x >= sel.width || y >= sel.height)
      return sel.inverted ? 1 : 0;
    const alpha = Buffer.from(sel.maskAlphaBase64, 'base64');
    const v = (alpha[y * sel.width + x] ?? 0) / 255;
    return sel.inverted ? 1 - v : v;
  }
  let inside: boolean;
  let dist = Number.POSITIVE_INFINITY;
  if (sel.kind === 'rect') {
    inside = x >= sel.x && x < sel.x + sel.width && y >= sel.y && y < sel.y + sel.height;
    dist = Math.min(x - sel.x, sel.x + sel.width - x, y - sel.y, sel.y + sel.height - y);
  } else if (sel.kind === 'ellipse') {
    const rx = sel.width / 2,
      ry = sel.height / 2;
    const nx = rx ? (x - sel.x - rx) / rx : 0,
      ny = ry ? (y - sel.y - ry) / ry : 0;
    const d = Math.hypot(nx, ny);
    inside = d <= 1;
    dist = (1 - d) * Math.min(rx, ry);
  } else {
    const pts = sel.points ?? [];
    inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i]!,
        b = pts[j]!;
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x)
        inside = !inside;
      const dx = b.x - a.x,
        dy = b.y - a.y;
      const t =
        dx || dy
          ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy)))
          : 0;
      dist = Math.min(dist, Math.hypot(x - (a.x + t * dx), y - (a.y + t * dy)));
    }
    if (!inside) dist = -dist;
  }
  let alpha = inside ? 1 : 0;
  const feather = sel.feather ?? 0;
  if (feather > 0 && Number.isFinite(dist)) alpha = Math.max(0, Math.min(1, 0.5 + dist / feather));
  return sel.inverted ? 1 - alpha : alpha;
}

/** Per-pixel selection alpha mask for filter/retouch engines (slice 4). */
export function selectionMask(doc: ImageDocument): Float32Array | null {
  if (!doc.selection) return null;
  const mask = new Float32Array(doc.width * doc.height);
  for (let y = 0; y < doc.height; y++)
    for (let x = 0; x < doc.width; x++)
      mask[y * doc.width + x] = selectionAlpha(doc.selection, x, y);
  return mask;
}

type Rgb = { r: number; g: number; b: number };
async function rawOf(pngBase64: string) {
  return sharp(Buffer.from(pngBase64, 'base64'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
}
async function pngOf(data: Buffer, width: number, height: number) {
  return (
    await sharp(data, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer()
  ).toString('base64');
}
function blendPixel(data: Buffer, i: number, color: Rgb, a: number) {
  const dstA = data[i + 3]! / 255,
    outA = a + dstA * (1 - a);
  if (outA <= 0) return;
  const mix = (src: number, dst: number) => Math.round((src * a + dst * dstA * (1 - a)) / outA);
  data[i] = mix(color.r, data[i]!);
  data[i + 1] = mix(color.g, data[i + 1]!);
  data[i + 2] = mix(color.b, data[i + 2]!);
  data[i + 3] = Math.round(outA * 255);
}

export async function fillLayer(
  layer: ImageLayer,
  doc: ImageDocument,
  color: Rgb,
  opacity: number,
): Promise<ImageLayer> {
  const { data, info } = await rawOf(layer.pngBase64);
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      blendPixel(
        data,
        (y * info.width + x) * 4,
        color,
        opacity * selectionAlpha(doc.selection, x, y),
      );
  return { ...layer, pngBase64: await pngOf(data, info.width, info.height) };
}

export async function gradientFill(
  layer: ImageLayer,
  doc: ImageDocument,
  g: {
    from: { x: number; y: number };
    to: { x: number; y: number };
    colorA: Rgb;
    colorB: Rgb;
    style: 'linear' | 'radial';
    opacity: number;
    reverse?: boolean;
  },
): Promise<ImageLayer> {
  const { data, info } = await rawOf(layer.pngBase64);
  const dx = g.to.x - g.from.x,
    dy = g.to.y - g.from.y;
  const len2 = dx * dx + dy * dy || 1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++) {
      let t =
        g.style === 'radial'
          ? Math.hypot(x - g.from.x, y - g.from.y) / Math.sqrt(len2)
          : ((x - g.from.x) * dx + (y - g.from.y) * dy) / len2;
      t = Math.max(0, Math.min(1, g.reverse ? 1 - t : t));
      const color = {
        r: Math.round(g.colorA.r + (g.colorB.r - g.colorA.r) * t),
        g: Math.round(g.colorA.g + (g.colorB.g - g.colorA.g) * t),
        b: Math.round(g.colorA.b + (g.colorB.b - g.colorA.b) * t),
      };
      blendPixel(
        data,
        (y * info.width + x) * 4,
        color,
        g.opacity * selectionAlpha(doc.selection, x, y),
      );
    }
  return { ...layer, pngBase64: await pngOf(data, info.width, info.height) };
}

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

type SharpInstance = ReturnType<typeof sharp>;

async function transformLayerPng(
  pngBase64: string,
  fn: (s: SharpInstance) => SharpInstance,
): Promise<string> {
  return (
    await fn(sharp(Buffer.from(pngBase64, 'base64')))
      .png()
      .toBuffer()
  ).toString('base64');
}
async function mapLayers(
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
  if (format === 'tiff') return pipeline.tiff({ quality }).toBuffer();
  if (format === 'gif') return pipeline.gif().toBuffer();
  if (format === 'avif') return pipeline.avif({ quality }).toBuffer();
  return pipeline.png().toBuffer();
}
