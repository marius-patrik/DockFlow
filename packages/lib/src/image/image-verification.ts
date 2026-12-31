/**
 * Slice 19 pure logic: verification matrices (§34) — blend-mode pixel
 * verification against independent reference formulas (PDF separable
 * blend modes), adjustment reference cases, the export matrix
 * (format × transparency × ICC × metadata × bit depth), the panel
 * inventory matrix, and document-size/performance tiers. The server
 * runs the real engine against these references; agents get the same
 * matrices via image.* (auto-MCP).
 */
import { FORMAT_REGISTRY } from '@dockflow/lib/image/image-access-formats';
import {
  mipLevels,
  precisionPath,
  tileGrid,
  validateCanvasSize,
} from '@dockflow/lib/image/image-engine';
import { IMAGE_PANELS } from '@dockflow/lib/image/image-workspace';

export type Rgb = [number, number, number];

const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

/* ---------------- blend reference (independent implementation) -------- */

function refChannel(mode: string, b: number, s: number): number {
  const bf = b / 255;
  const sf = s / 255;
  switch (mode) {
    case 'multiply':
      return bf * sf * 255;
    case 'screen':
      return (1 - (1 - bf) * (1 - sf)) * 255;
    case 'darken':
      return Math.min(b, s);
    case 'lighten':
      return Math.max(b, s);
    case 'color-burn':
      return sf === 0 ? 0 : Math.max(0, 1 - (1 - bf) / sf) * 255;
    case 'linear-burn':
      return Math.max(0, bf + sf - 1) * 255;
    case 'color-dodge':
      return sf === 1 ? 255 : Math.min(1, bf / (1 - sf)) * 255;
    case 'linear-dodge':
      return Math.min(1, bf + sf) * 255;
    case 'overlay':
      return (bf <= 0.5 ? 2 * bf * sf : 1 - 2 * (1 - bf) * (1 - sf)) * 255;
    case 'soft-light': {
      const d = bf <= 0.25 ? ((16 * bf - 12) * bf + 4) * bf : Math.sqrt(bf);
      return (sf <= 0.5 ? bf - (1 - 2 * sf) * bf * (1 - bf) : bf + (2 * sf - 1) * (d - bf)) * 255;
    }
    case 'hard-light':
      return (sf <= 0.5 ? 2 * bf * sf : 1 - 2 * (1 - bf) * (1 - sf)) * 255;
    case 'vivid-light':
      return sf <= 0.5
        ? refChannel('color-burn', b, 2 * s)
        : refChannel('color-dodge', b, 2 * (s - 127.5));
    case 'linear-light':
      return sf <= 0.5
        ? refChannel('linear-burn', b, 2 * s)
        : refChannel('linear-dodge', b, 2 * (s - 127.5));
    case 'pin-light':
      return sf <= 0.5 ? Math.min(b, 2 * s) : Math.max(b, 2 * (s - 127.5));
    case 'hard-mix':
      return refChannel('vivid-light', b, s) < 127.5 ? 0 : 255;
    case 'difference':
      return Math.abs(b - s);
    case 'exclusion':
      return (bf + sf - 2 * bf * sf) * 255;
    case 'subtract':
      return Math.max(0, b - s);
    case 'divide':
      return s === 0 ? 255 : Math.min(255, (b / s) * 255);
    default:
      return s;
  }
}

function lum(c: Rgb) {
  return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
}
function hsl(c: Rgb): [number, number, number] {
  const [r, g, b] = c.map((v) => v / 255) as Rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function fromHsl(h: number, s: number, l: number): Rgb {
  if (!s) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    t = ((t % 1) + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}

/** Reference blend of opaque src over opaque dst. Behind/Clear/Dissolve
 * are alpha modes and verified through composite cases instead. */
export function referenceBlend(mode: string, dst: Rgb, src: Rgb): Rgb {
  if (mode === 'darker-color') return lum(src) < lum(dst) ? src : dst;
  if (mode === 'lighter-color') return lum(src) > lum(dst) ? src : dst;
  if (['hue', 'saturation', 'color', 'luminosity'].includes(mode)) {
    const [dh, ds, dl] = hsl(dst);
    const [sh, ss, sl] = hsl(src);
    const out =
      mode === 'hue'
        ? fromHsl(sh, ds, dl)
        : mode === 'saturation'
          ? fromHsl(dh, ss, dl)
          : mode === 'color'
            ? fromHsl(sh, ss, dl)
            : fromHsl(dh, ds, sl);
    return out.map(clamp255) as Rgb;
  }
  return [0, 1, 2].map((c) => clamp255(refChannel(mode, dst[c]!, src[c]!))) as Rgb;
}

export const BLEND_SWATCHES: { dst: Rgb; src: Rgb }[] = [
  { dst: [200, 100, 50], src: [30, 160, 220] },
  { dst: [64, 64, 64], src: [192, 192, 192] },
  { dst: [255, 128, 0], src: [0, 128, 255] },
  { dst: [17, 240, 99], src: [230, 20, 180] },
];

/** Per-mode tolerance in 8-bit units (soft-light approximation and the
 * HSL nonseparable family vs Photoshop's luminosity model). */
export function blendTolerance(mode: string): number {
  if (mode === 'soft-light') return 2;
  if (['hue', 'saturation', 'color', 'luminosity'].includes(mode)) return 2;
  return 2;
}

/** Quantise a 0..255 value through a bit-depth path and back. */
export function depthRoundTrip(value: number, bitDepth: 8 | 16 | 32): number {
  const path = precisionPath(bitDepth);
  if (bitDepth === 32) return value;
  const scaled = Math.round((value / 255) * path.maxValue);
  return Math.round((scaled / path.maxValue) * 255);
}

/* ---------------- adjustment reference cases -------------------------- */

export interface AdjustmentCase {
  type: string;
  params: Record<string, unknown>;
  input: Rgb;
  /** Property the output must satisfy, checked by the runner. */
  expect:
    | 'identity'
    | 'brighter'
    | 'darker'
    | 'gray'
    | 'inverted'
    | 'binary'
    | 'redder'
    | 'bluer'
    | 'changed';
  note: string;
}

export const ADJUSTMENT_CASES: AdjustmentCase[] = [
  {
    type: 'brightness-contrast',
    params: {},
    input: [100, 120, 140],
    expect: 'identity',
    note: 'zero params',
  },
  {
    type: 'brightness-contrast',
    params: { brightness: 0.2 },
    input: [100, 120, 140],
    expect: 'brighter',
    note: '+brightness',
  },
  {
    type: 'levels',
    params: { inputBlack: 50, inputWhite: 200 },
    input: [100, 120, 140],
    expect: 'changed',
    note: 'input range stretch',
  },
  {
    type: 'curves',
    params: {
      curvePoints: [
        { x: 0, y: 0 },
        { x: 128, y: 180 },
        { x: 255, y: 255 },
      ],
    },
    input: [128, 128, 128],
    expect: 'brighter',
    note: 'midpoint lifted',
  },
  {
    type: 'exposure',
    params: { exposure: 1 },
    input: [60, 80, 100],
    expect: 'brighter',
    note: '+1 stop',
  },
  {
    type: 'vibrance',
    params: { vibrance: 0.8 },
    input: [180, 120, 110],
    expect: 'redder',
    note: 'muted colour boosted',
  },
  {
    type: 'hue-saturation',
    params: { hue: 120 },
    input: [255, 0, 0],
    expect: 'changed',
    note: 'red rotated to green',
  },
  {
    type: 'color-balance',
    params: { midtones: [0.5, 0, -0.5] },
    input: [128, 128, 128],
    expect: 'redder',
    note: 'midtone red/cyan shift',
  },
  { type: 'black-white', params: {}, input: [200, 80, 40], expect: 'gray', note: 'luminance mix' },
  {
    type: 'photo-filter',
    params: { color: { r: 255, g: 140, b: 40 }, density: 0.6 },
    input: [128, 128, 128],
    expect: 'redder',
    note: 'warming filter',
  },
  {
    type: 'channel-mixer',
    params: {
      mixer: [
        [0, 0, 1],
        [0, 1, 0],
        [1, 0, 0],
      ],
    },
    input: [200, 100, 50],
    expect: 'bluer',
    note: 'R/B swapped',
  },
  {
    type: 'color-lookup',
    params: { lutGrade: 'warm' },
    input: [128, 128, 128],
    expect: 'redder',
    note: 'warm LUT grade',
  },
  { type: 'invert', params: {}, input: [10, 100, 250], expect: 'inverted', note: '255-v' },
  {
    type: 'posterize',
    params: { levels: 2 },
    input: [100, 180, 30],
    expect: 'binary',
    note: '2 levels',
  },
  {
    type: 'threshold',
    params: { threshold: 128 },
    input: [200, 200, 200],
    expect: 'binary',
    note: 'above threshold white',
  },
  {
    type: 'gradient-map',
    params: { colorA: { r: 0, g: 0, b: 80 }, colorB: { r: 255, g: 200, b: 0 } },
    input: [40, 40, 40],
    expect: 'bluer',
    note: 'shadows map to colour A',
  },
  {
    type: 'selective-color',
    params: { selectiveRange: 'reds', selectiveCmyk: [0.5, 0, 0, 0] },
    input: [220, 40, 40],
    expect: 'changed',
    note: 'cyan added to reds',
  },
  {
    type: 'shadows-highlights',
    params: { shadowAmount: 0.6, highlightAmount: 0 },
    input: [30, 30, 30],
    expect: 'brighter',
    note: 'shadows lifted',
  },
  {
    type: 'hdr-toning',
    params: { density: 0.8 },
    input: [200, 150, 100],
    expect: 'changed',
    note: 'local tone mapping',
  },
  { type: 'desaturate', params: {}, input: [200, 80, 40], expect: 'gray', note: '(max+min)/2' },
  {
    type: 'match-color',
    params: { matchMean: [180, 90, 60], color: { r: 128, g: 128, b: 128 } },
    input: [128, 128, 128],
    expect: 'redder',
    note: 'mean shifted to target',
  },
  {
    type: 'replace-color',
    params: {
      replaceFrom: { r: 255, g: 0, b: 0 },
      replaceTo: { r: 0, g: 0, b: 255 },
      fuzziness: 60,
    },
    input: [250, 10, 10],
    expect: 'bluer',
    note: 'red replaced with blue',
  },
  {
    type: 'equalize',
    params: { equalizeCdf: [0, 0.1, 0.3, 0.7, 1] },
    input: [64, 64, 64],
    expect: 'darker',
    note: 'CDF remap',
  },
  {
    type: 'variations',
    params: { variation: 'more-red', density: 0.5 },
    input: [128, 128, 128],
    expect: 'redder',
    note: 'variation step',
  },
];

export function adjustmentExpectationMet(
  expect: AdjustmentCase['expect'],
  input: Rgb,
  out: Rgb,
): boolean {
  const inLum = lum(input);
  const outLum = lum(out);
  switch (expect) {
    case 'identity':
      return out.every((v, c) => Math.abs(v - input[c]!) <= 1);
    case 'brighter':
      return outLum > inLum + 2;
    case 'darker':
      return outLum < inLum - 2;
    case 'gray':
      return out[0] === out[1] && out[1] === out[2];
    case 'inverted':
      return out.every((v, c) => v === 255 - input[c]!);
    case 'binary':
      return out.every((v) => v === 0 || v === 255);
    case 'redder':
      return out[0] - out[2] > input[0] - input[2] + 2;
    case 'bluer':
      return out[2] - out[0] > input[2] - input[0] + 2;
    case 'changed':
      return out.some((v, c) => Math.abs(v - input[c]!) > 2);
  }
}

/* ---------------- export matrix --------------------------------------- */

export interface ExportMatrixRow {
  format: string;
  transparency: 'alpha' | 'flattened' | 'status';
  icc: 'embed' | 'status';
  metadata: 'embed' | 'strip' | 'status';
  bitDepths: number[];
  write: string;
  note: string;
}

const EXPORT_EXTRAS: Record<string, Partial<ExportMatrixRow>> = {
  png: { icc: 'embed', transparency: 'alpha', metadata: 'embed', bitDepths: [8] },
  jpeg: { icc: 'embed', transparency: 'flattened', metadata: 'embed', bitDepths: [8] },
  webp: { icc: 'embed', transparency: 'alpha', metadata: 'embed', bitDepths: [8] },
  avif: { icc: 'embed', transparency: 'alpha', metadata: 'embed', bitDepths: [8, 10] },
  gif: { transparency: 'alpha', metadata: 'strip', bitDepths: [8] },
  tiff: { icc: 'embed', transparency: 'alpha', metadata: 'embed', bitDepths: [8] },
  psd: { icc: 'embed', transparency: 'alpha', metadata: 'embed', bitDepths: [8] },
  psb: { icc: 'embed', transparency: 'alpha', metadata: 'embed', bitDepths: [8] },
  pdf: { transparency: 'flattened', metadata: 'embed', bitDepths: [8] },
  svg: { transparency: 'alpha', metadata: 'strip', bitDepths: [] },
  eps: { transparency: 'status', icc: 'status', metadata: 'status', bitDepths: [] },
  heic: { transparency: 'status', icc: 'status', metadata: 'status', bitDepths: [] },
  jxl: { transparency: 'alpha', icc: 'embed', metadata: 'strip', bitDepths: [8, 16] },
  exr: { transparency: 'alpha', icc: 'status', metadata: 'strip', bitDepths: [16, 32] },
  hdr: { transparency: 'flattened', icc: 'status', metadata: 'strip', bitDepths: [32] },
  tga: { transparency: 'alpha', metadata: 'strip', bitDepths: [8] },
  bmp: { transparency: 'flattened', metadata: 'strip', bitDepths: [8] },
  ico: { transparency: 'alpha', metadata: 'strip', bitDepths: [8] },
  cineon: { transparency: 'flattened', metadata: 'strip', bitDepths: [8, 10, 12, 16] },
  dpx: { transparency: 'alpha', metadata: 'strip', bitDepths: [8, 10, 12, 16, 32] },
  pcx: { transparency: 'alpha', metadata: 'strip', bitDepths: [8] },
  sgi: { transparency: 'alpha', metadata: 'strip', bitDepths: [8, 16] },
  iff: { transparency: 'alpha', metadata: 'strip', bitDepths: [8] },
  jp2: { transparency: 'alpha', icc: 'embed', metadata: 'strip', bitDepths: [8, 16] },
};

export const EXPORT_MATRIX_FORMATS = [
  'png',
  'jpeg',
  'webp',
  'avif',
  'heic',
  'jxl',
  'gif',
  'tiff',
  'psd',
  'psb',
  'pdf',
  'svg',
  'eps',
  'exr',
  'hdr',
  'tga',
  'bmp',
  'ico',
  'cineon',
  'dpx',
  'pcx',
  'sgi',
  'iff',
  'jp2',
];

export function exportMatrix(): ExportMatrixRow[] {
  return EXPORT_MATRIX_FORMATS.map((format) => {
    const entry = FORMAT_REGISTRY.find((f) => f.id === format);
    const extra = EXPORT_EXTRAS[format] ?? {};
    return {
      format,
      transparency: extra.transparency ?? 'status',
      icc: extra.icc ?? 'status',
      metadata: extra.metadata ?? 'status',
      bitDepths: extra.bitDepths ?? [],
      write: entry?.write ?? 'unsupported',
      note: entry?.notes ?? 'Not in the format registry.',
    };
  });
}

/* ---------------- panel inventory matrix ------------------------------ */

export interface PanelMatrixRow {
  id: string;
  label: string;
  group: string;
  capabilities: string[];
}

export function panelMatrix(): PanelMatrixRow[] {
  return IMAGE_PANELS.map((p) => ({
    id: p.id,
    label: p.label,
    group: p.group,
    capabilities: ['open', 'close', 'dock', 'float', 'search', 'options', 'persistence'],
  }));
}

/* ---------------- document-size / performance tiers ------------------- */

export interface SizeTier {
  id: string;
  width: number;
  height: number;
  layers: number;
  bitDepth: 8 | 16 | 32;
  tiles: number;
  mipLevels: number;
  estimatedBytes: number;
  withinLimits: boolean;
  note: string;
}

export function sizeTiers(): SizeTier[] {
  const tiers: [string, number, number, number, 8 | 16 | 32, string][] = [
    ['photo-1k', 1024, 1024, 8, 8, '1k×1k photo edit end-to-end'],
    ['layered-8k', 8192, 8192, 24, 8, '8k×8k layered'],
    ['psb-30k', 30000, 30000, 4, 8, '30k×30k PSB open/paint/save (PSD side limit)'],
    ['layers-100', 2048, 2048, 120, 8, '100+ layers'],
    ['adjustments-50', 2048, 2048, 60, 8, '50+ adjustment layers'],
    ['hdr-32', 4096, 4096, 6, 32, '32-bit HDR merge'],
    ['cmyk-16', 4961, 3508, 10, 16, '16-bit CMYK print proof (A4 300dpi)'],
  ];
  return tiers.map(([id, width, height, layers, bitDepth, note]) => {
    const grid = tileGrid(width, height);
    const valid = validateCanvasSize(width, height);
    return {
      id,
      width,
      height,
      layers,
      bitDepth,
      tiles: grid.count,
      mipLevels: mipLevels(width, height).length,
      estimatedBytes: width * height * precisionPath(bitDepth).bytesPerPixel * layers,
      withinLimits: valid.ok,
      note,
    };
  });
}

export function verificationCatalogue() {
  return {
    sections: [
      { id: 'blend', label: 'Blend-mode pixel verification', cases: BLEND_SWATCHES.length },
      { id: 'adjustments', label: 'Adjustment verification', cases: ADJUSTMENT_CASES.length },
      { id: 'export', label: 'Export matrix', cases: EXPORT_MATRIX_FORMATS.length },
      { id: 'panels', label: 'Panel inventory', cases: IMAGE_PANELS.length },
      { id: 'sizes', label: 'Document-size / performance', cases: sizeTiers().length },
    ],
    exportMatrix: exportMatrix(),
    panelMatrix: panelMatrix(),
    sizeTiers: sizeTiers(),
  };
}
