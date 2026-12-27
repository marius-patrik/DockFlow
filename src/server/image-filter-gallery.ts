import type { FilterParams } from './image-filters';

/**
 * Slice 20 (§35): the 68 gallery filters — Blur Gallery, the missing
 * Distort/Pixelate/Render/Stylize/Other filters, and the full Artistic,
 * Brush Strokes, Sketch and Texture families, plus the five workspace
 * filters in one-shot form. Deterministic (seeded), alpha-preserving on
 * opaque input; selection masking and smart-filter opacity are applied by
 * applyFilterRaw in image-filters.ts, which delegates here.
 * Artistic/sketch/texture results are deterministic approximations of
 * Adobe's proprietary algorithms (contract: docs/plans/image-filter-verification.md).
 */
export type GalleryFilterId =
  | 'lens-blur'
  | 'shape-blur'
  | 'field-blur'
  | 'iris-blur'
  | 'tilt-shift'
  | 'path-blur'
  | 'spin-blur'
  | 'displace'
  | 'glass'
  | 'ocean-ripple'
  | 'colour-halftone'
  | 'fibers'
  | 'flame'
  | 'lighting-effects'
  | 'picture-frame'
  | 'tree'
  | 'extrude'
  | 'oil-paint'
  | 'tiles'
  | 'hsb-hsl'
  | 'coloured-pencil'
  | 'cutout'
  | 'dry-brush'
  | 'film-grain'
  | 'fresco'
  | 'neon-glow'
  | 'paint-daubs'
  | 'palette-knife'
  | 'plastic-wrap'
  | 'poster-edges'
  | 'rough-pastels'
  | 'smudge-stick'
  | 'sponge'
  | 'underpainting'
  | 'watercolour'
  | 'accented-edges'
  | 'angled-strokes'
  | 'crosshatch'
  | 'dark-strokes'
  | 'ink-outlines'
  | 'spatter'
  | 'sprayed-strokes'
  | 'sumi-e'
  | 'bas-relief'
  | 'chalk-charcoal'
  | 'charcoal'
  | 'chrome'
  | 'conte-crayon'
  | 'graphic-pen'
  | 'halftone-pattern'
  | 'note-paper'
  | 'photocopy'
  | 'plaster'
  | 'reticulation'
  | 'stamp'
  | 'torn-edges'
  | 'water-paper'
  | 'craquelure'
  | 'grain'
  | 'mosaic-tiles'
  | 'patchwork'
  | 'stained-glass'
  | 'texturizer'
  | 'adaptive-wide-angle'
  | 'camera-raw-filter'
  | 'lens-correction'
  | 'liquify'
  | 'vanishing-point';

export const GALLERY_FILTER_IDS: GalleryFilterId[] = [
  'lens-blur',
  'shape-blur',
  'field-blur',
  'iris-blur',
  'tilt-shift',
  'path-blur',
  'spin-blur',
  'displace',
  'glass',
  'ocean-ripple',
  'colour-halftone',
  'fibers',
  'flame',
  'lighting-effects',
  'picture-frame',
  'tree',
  'extrude',
  'oil-paint',
  'tiles',
  'hsb-hsl',
  'coloured-pencil',
  'cutout',
  'dry-brush',
  'film-grain',
  'fresco',
  'neon-glow',
  'paint-daubs',
  'palette-knife',
  'plastic-wrap',
  'poster-edges',
  'rough-pastels',
  'smudge-stick',
  'sponge',
  'underpainting',
  'watercolour',
  'accented-edges',
  'angled-strokes',
  'crosshatch',
  'dark-strokes',
  'ink-outlines',
  'spatter',
  'sprayed-strokes',
  'sumi-e',
  'bas-relief',
  'chalk-charcoal',
  'charcoal',
  'chrome',
  'conte-crayon',
  'graphic-pen',
  'halftone-pattern',
  'note-paper',
  'photocopy',
  'plaster',
  'reticulation',
  'stamp',
  'torn-edges',
  'water-paper',
  'craquelure',
  'grain',
  'mosaic-tiles',
  'patchwork',
  'stained-glass',
  'texturizer',
  'adaptive-wide-angle',
  'camera-raw-filter',
  'lens-correction',
  'liquify',
  'vanishing-point',
];

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded value-noise fBm field in 0..1, sampled in normalised coords. */
function noiseField(seed: number, octaves = 4) {
  const rand = rng(seed);
  const grids: { size: number; values: Float32Array }[] = [];
  for (let o = 0; o < octaves; o++) {
    const size = 2 ** (o + 2) + 1;
    const values = new Float32Array(size * size);
    for (let i = 0; i < values.length; i++) values[i] = rand();
    grids.push({ size, values });
  }
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    let value = 0;
    let amp = 0.5;
    let total = 0;
    for (const grid of grids) {
      const gx = clamp01(u) * (grid.size - 1);
      const gy = clamp01(v) * (grid.size - 1);
      const x0 = Math.min(grid.size - 2, Math.floor(gx));
      const y0 = Math.min(grid.size - 2, Math.floor(gy));
      const fx = smooth(gx - x0);
      const fy = smooth(gy - y0);
      const at = (xx: number, yy: number) => grid.values[yy * grid.size + xx]!;
      value +=
        (at(x0, y0) * (1 - fx) * (1 - fy) +
          at(x0 + 1, y0) * fx * (1 - fy) +
          at(x0, y0 + 1) * (1 - fx) * fy +
          at(x0 + 1, y0 + 1) * fx * fy) *
        amp;
      total += amp;
      amp /= 2;
    }
    return value / total;
  };
}

function sample(src: Buffer, w: number, h: number, x: number, y: number, out: number[]) {
  const x0 = Math.max(0, Math.min(w - 1, Math.floor(x)));
  const y0 = Math.max(0, Math.min(h - 1, Math.floor(y)));
  const x1 = Math.min(w - 1, x0 + 1);
  const y1 = Math.min(h - 1, y0 + 1);
  const fx = clamp01(x - x0);
  const fy = clamp01(y - y0);
  for (let c = 0; c < 4; c++) {
    const top = src[(y0 * w + x0) * 4 + c]! * (1 - fx) + src[(y0 * w + x1) * 4 + c]! * fx;
    const bot = src[(y1 * w + x0) * 4 + c]! * (1 - fx) + src[(y1 * w + x1) * 4 + c]! * fx;
    out[c] = top * (1 - fy) + bot * fy;
  }
}

function remap(
  src: Buffer,
  w: number,
  h: number,
  map: (x: number, y: number) => [number, number],
): Buffer {
  const out = Buffer.from(src);
  const px = [0, 0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [sx, sy] = map(x, y);
      sample(src, w, h, sx, sy, px);
      const i = (y * w + x) * 4;
      for (let c = 0; c < 4; c++) out[i + c] = clamp(px[c]!);
    }
  return out;
}

/** Separable box blur, RGB only (alpha preserved). */
function boxBlur(src: Buffer, w: number, h: number, radius: number): Buffer {
  const r = Math.max(1, Math.min(64, Math.round(radius)));
  const tmp = Buffer.from(src);
  const out = Buffer.from(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++)
          sum += src[(y * w + Math.max(0, Math.min(w - 1, x + k))) * 4 + c]!;
        tmp[i + c] = clamp(sum / (2 * r + 1));
      }
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++)
          sum += tmp[(Math.max(0, Math.min(h - 1, y + k)) * w + x) * 4 + c]!;
        out[i + c] = clamp(sum / (2 * r + 1));
      }
    }
  return out;
}

/** Blend src toward other by a per-pixel weight field (0..1). */
function blendField(
  src: Buffer,
  other: Buffer,
  w: number,
  h: number,
  weight: (x: number, y: number, i: number) => number,
): Buffer {
  const out = Buffer.from(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = clamp01(weight(x, y, i));
      for (let c = 0; c < 3; c++) out[i + c] = clamp(src[i + c]! * (1 - a) + other[i + c]! * a);
    }
  return out;
}

function mapPixels(
  src: Buffer,
  w: number,
  h: number,
  fn: (r: number, g: number, b: number, x: number, y: number) => [number, number, number],
): Buffer {
  const out = Buffer.from(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const [r, g, b] = fn(src[i]!, src[i + 1]!, src[i + 2]!, x, y);
      out[i] = clamp(r);
      out[i + 1] = clamp(g);
      out[i + 2] = clamp(b);
    }
  return out;
}

const posterize = (src: Buffer, w: number, h: number, levels: number) =>
  mapPixels(src, w, h, (r, g, b) => {
    const q = (v: number) => Math.round((v / 255) * (levels - 1)) * (255 / (levels - 1));
    return [q(r), q(g), q(b)];
  });

const saturate = (src: Buffer, w: number, h: number, factor: number) =>
  mapPixels(src, w, h, (r, g, b) => {
    const l = lum(r, g, b);
    return [l + (r - l) * factor, l + (g - l) * factor, l + (b - l) * factor];
  });

/** Sobel edge magnitude of luminance, 0..~1 per pixel. */
function edgeField(src: Buffer, w: number, h: number): Float32Array {
  const lumAt = (x: number, y: number) => {
    const i = (Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 4;
    return lum(src[i]!, src[i + 1]!, src[i + 2]!);
  };
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gx =
        lumAt(x + 1, y - 1) +
        2 * lumAt(x + 1, y) +
        lumAt(x + 1, y + 1) -
        (lumAt(x - 1, y - 1) + 2 * lumAt(x - 1, y) + lumAt(x - 1, y + 1));
      const gy =
        lumAt(x - 1, y + 1) +
        2 * lumAt(x, y + 1) +
        lumAt(x + 1, y + 1) -
        (lumAt(x - 1, y - 1) + 2 * lumAt(x, y - 1) + lumAt(x + 1, y - 1));
      out[y * w + x] = clamp01(Math.hypot(gx, gy) / 720);
    }
  return out;
}

/** Directional stroke smear along an angle, with optional seeded jitter. */
function smear(
  src: Buffer,
  w: number,
  h: number,
  angleDeg: number,
  length: number,
  seed = 0,
): Buffer {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const steps = Math.max(2, Math.round(length));
  const rand = seed ? rng(seed) : null;
  const jitter = new Float32Array(w * h);
  if (rand) for (let i = 0; i < jitter.length; i++) jitter[i] = (rand() * 2 - 1) * length * 0.4;
  const out = Buffer.from(src);
  const px = [0, 0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const acc = [0, 0, 0];
      const j = jitter[y * w + x]!;
      for (let s = 0; s < steps; s++) {
        const t = (s / (steps - 1) - 0.5) * length + j;
        sample(src, w, h, x + dx * t, y + dy * t, px);
        for (let c = 0; c < 3; c++) acc[c]! += px[c]!;
      }
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) out[i + c] = clamp(acc[c]! / steps);
    }
  return out;
}

/** Paper/canvas grain multiply from a seeded field. */
function paperize(src: Buffer, w: number, h: number, seed: number, strength: number): Buffer {
  const field = noiseField(seed, 5);
  return mapPixels(src, w, h, (r, g, b, x, y) => {
    const n =
      1 -
      strength +
      field(x / w, y / h) * strength * 2 * 0.5 +
      (field(y / h, x / w) - 0.5) * strength;
    return [r * n, g * n, b * n];
  });
}

/** Cell-average fill (daubs / stained glass / patchwork base). */
function cellAverage(src: Buffer, w: number, h: number, cell: number, jitterSeed = 0): Buffer {
  const size = Math.max(2, Math.round(cell));
  const out = Buffer.from(src);
  const rand = jitterSeed ? rng(jitterSeed) : null;
  for (let cy = 0; cy < h; cy += size)
    for (let cx = 0; cx < w; cx += size) {
      const x1 = Math.min(w, cx + size);
      const y1 = Math.min(h, cy + size);
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (let y = cy; y < y1; y++)
        for (let x = cx; x < x1; x++) {
          const i = (y * w + x) * 4;
          r += src[i]!;
          g += src[i + 1]!;
          b += src[i + 2]!;
          n++;
        }
      const shade = rand ? 0.85 + rand() * 0.3 : 1;
      for (let y = cy; y < y1; y++)
        for (let x = cx; x < x1; x++) {
          const i = (y * w + x) * 4;
          out[i] = clamp((r / n) * shade);
          out[i + 1] = clamp((g / n) * shade);
          out[i + 2] = clamp((b / n) * shade);
        }
    }
  return out;
}

/** Darken/lighten cell borders (leading, grout, cracks, stitching). */
function cellBorders(
  src: Buffer,
  w: number,
  h: number,
  cell: number,
  border: [number, number, number],
  widthPx = 1,
  dashed = false,
): Buffer {
  const size = Math.max(2, Math.round(cell));
  return mapPixels(src, w, h, (r, g, b, x, y) => {
    const onEdge = x % size < widthPx || y % size < widthPx;
    if (!onEdge) return [r, g, b];
    if (dashed && (x + y) % 6 >= 3) return [r, g, b];
    return border;
  });
}

function embossGray(src: Buffer, w: number, h: number, angleDeg: number, strength: number): Buffer {
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const lumAt = (x: number, y: number) => {
    const i = (Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))) * 4;
    return lum(src[i]!, src[i + 1]!, src[i + 2]!);
  };
  return mapPixels(src, w, h, (_r, _g, _b, x, y) => {
    const grad = (lumAt(x + dx * 2, y + dy * 2) - lumAt(x - dx * 2, y - dy * 2)) * strength;
    const v = 128 + grad;
    return [v, v, v];
  });
}

export function applyGalleryFilterRaw(
  src: Buffer,
  w: number,
  h: number,
  filter: GalleryFilterId,
  p: FilterParams,
): Buffer {
  const radius = p.radius ?? 4;
  const amount = p.amount ?? 1;
  const seed = p.seed ?? 7;
  const cx = (p.centerX ?? 0.5) * w;
  const cy = (p.centerY ?? 0.5) * h;
  switch (filter) {
    // --- Blur / Blur Gallery: variable-blur weight fields ---
    case 'lens-blur': {
      const blurred = boxBlur(src, w, h, radius);
      return blendField(
        src,
        blurred,
        w,
        h,
        (_x, _y, i) =>
          clamp01(Math.abs(lum(src[i]!, src[i + 1]!, src[i + 2]!) - 128) / 110) * amount,
      );
    }
    case 'shape-blur': {
      // Diamond-aperture bokeh: average over a diamond neighbourhood.
      const r = Math.max(1, Math.round(radius));
      const out = Buffer.from(src);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const acc = [0, 0, 0];
          let n = 0;
          for (let dy = -r; dy <= r; dy++)
            for (let dx = -(r - Math.abs(dy)); dx <= r - Math.abs(dy); dx++) {
              const j =
                (Math.max(0, Math.min(h - 1, y + dy)) * w + Math.max(0, Math.min(w - 1, x + dx))) *
                4;
              for (let c = 0; c < 3; c++) acc[c]! += src[j + c]!;
              n++;
            }
          const i = (y * w + x) * 4;
          for (let c = 0; c < 3; c++)
            out[i + c] = clamp(src[i + c]! * (1 - amount) + (acc[c]! / n) * amount);
        }
      return out;
    }
    case 'field-blur': {
      const blurred = boxBlur(src, w, h, radius);
      return blendField(
        src,
        blurred,
        w,
        h,
        (x, y) => clamp01(Math.abs(x / w - 0.3) + Math.abs(y / h - 0.5) * 0.5) * amount,
      );
    }
    case 'iris-blur': {
      const blurred = boxBlur(src, w, h, radius);
      return blendField(src, blurred, w, h, (x, y) => {
        const d = Math.hypot((x - cx) / (w * 0.32), (y - cy) / (h * 0.32));
        return clamp01((d - 0.75) / 0.6) * amount;
      });
    }
    case 'tilt-shift': {
      const blurred = boxBlur(src, w, h, radius);
      const shifted = blendField(
        src,
        blurred,
        w,
        h,
        (_x, y) => clamp01((Math.abs(y - cy) / (h * 0.5) - 0.25) / 0.55) * amount,
      );
      return saturate(shifted, w, h, 1.25);
    }
    case 'path-blur': {
      const dist = Math.max(2, Math.round(p.distance ?? 18));
      const base = ((p.angle ?? 20) * Math.PI) / 180;
      const out = Buffer.from(src);
      const px = [0, 0, 0, 0];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const acc = [0, 0, 0];
          const steps = 14;
          for (let s = 0; s < steps; s++) {
            const t = s / (steps - 1) - 0.5;
            const a = base + t * 0.9; // curved path
            sample(src, w, h, x + Math.cos(a) * t * dist, y + Math.sin(a) * t * dist, px);
            for (let c = 0; c < 3; c++) acc[c]! += px[c]!;
          }
          const i = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) out[i + c] = clamp(acc[c]! / steps);
        }
      return out;
    }
    case 'spin-blur': {
      const spread = (amount * Math.PI) / 180;
      const maxR = Math.max(w, h) * 0.55;
      const out = Buffer.from(src);
      const px = [0, 0, 0, 0];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const d = Math.hypot(x - cx, y - cy);
          const local = spread * clamp01(d / maxR);
          const acc = [0, 0, 0];
          const steps = 16;
          for (let s = 0; s < steps; s++) {
            const a = local * (s / (steps - 1) - 0.5);
            const cos = Math.cos(a);
            const sin = Math.sin(a);
            sample(
              src,
              w,
              h,
              cx + (x - cx) * cos - (y - cy) * sin,
              cy + (x - cx) * sin + (y - cy) * cos,
              px,
            );
            for (let c = 0; c < 3; c++) acc[c]! += px[c]!;
          }
          const i = (y * w + x) * 4;
          for (let c = 0; c < 3; c++) out[i + c] = clamp(acc[c]! / steps);
        }
      return out;
    }
    // --- Distort ---
    case 'displace': {
      const fx = noiseField(seed);
      const fy = noiseField(seed + 101);
      const scale = amount * Math.max(w, h) * 0.08;
      return remap(src, w, h, (x, y) => [
        x + (fx(x / w, y / h) - 0.5) * 2 * scale,
        y + (fy(x / w, y / h) - 0.5) * 2 * scale,
      ]);
    }
    case 'glass': {
      const cell = Math.max(2, p.cellSize ?? 8);
      const rand = rng(seed);
      const offsets = new Map<string, [number, number]>();
      return remap(src, w, h, (x, y) => {
        const key = `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
        if (!offsets.has(key))
          offsets.set(key, [
            (rand() * 2 - 1) * cell * 0.6 * amount,
            (rand() * 2 - 1) * cell * 0.6 * amount,
          ]);
        const [ox, oy] = offsets.get(key)!;
        return [x + ox, y + oy];
      });
    }
    case 'ocean-ripple':
      return remap(src, w, h, (x, y) => [
        x + Math.sin((y / Math.max(2, radius * 2)) * Math.PI * 2 + Math.sin(x / 23)) * amount * 3,
        y + Math.cos((x / Math.max(2, radius * 2)) * Math.PI * 2 + Math.cos(y / 19)) * amount * 3,
      ]);
    // --- Pixelate / Render / Stylize / Other ---
    case 'colour-halftone': {
      const cell = Math.max(3, p.cellSize ?? 6);
      const angles = [15, 45, 75].map((a) => (a * Math.PI) / 180);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const vals = [r, g, b];
        return vals.map((v, c) => {
          const cos = Math.cos(angles[c]!);
          const sin = Math.sin(angles[c]!);
          const u = ((((x * cos + y * sin) % cell) + cell) % cell) - cell / 2;
          const vv = ((((-x * sin + y * cos) % cell) + cell) % cell) - cell / 2;
          const dotR = (cell / 2) * Math.sqrt(1 - v / 255) * amount;
          return Math.hypot(u, vv) < dotR ? 40 : 245;
        }) as [number, number, number];
      });
    }
    case 'fibers': {
      const field = noiseField(seed, 5);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const f = field(x / (w * 6), y / h); // stretched horizontally = fibers
        const n = 0.55 + f * 0.9 * amount;
        return [r * n, g * n, b * n];
      });
    }
    case 'lighting-effects': {
      const edges = edgeField(src, w, h);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const d = Math.hypot(x - cx, y - cy) / Math.max(w, h);
        const spot = Math.max(0.15, 1.35 - d * 1.6) * amount;
        const spec = edges[y * w + x]! * Math.max(0, 1 - d * 2) * 90;
        return [r * spot + spec, g * spot + spec, b * spot + spec * 0.9];
      });
    }
    case 'flame': {
      const field = noiseField(seed, 5);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const u = (x - cx) / (w * 0.22);
        const v = (cy - y) / (h * 0.75); // 0 at base, 1 at tip
        const sway = (field(x / w, y / h) - 0.5) * 0.9 * Math.max(0, v);
        const widthAt =
          Math.max(0.02, 1 - v) * (0.55 + 0.45 * Math.sin(Math.min(1, Math.max(0, v)) * Math.PI));
        const inside = v > -0.05 && v < 1.05 ? clamp01(1 - Math.abs(u + sway) / widthAt) : 0;
        const heat = inside * (1 - Math.max(0, v) * 0.75) * amount;
        const fr = clamp(heat * 510);
        const fg = clamp(heat * heat * 420);
        const fb = clamp(Math.max(0, heat - 0.75) * 600);
        return [Math.max(r, fr), Math.max(g, fg), Math.max(b, fb)];
      });
    }
    case 'picture-frame': {
      const frameW = Math.max(4, Math.min(w, h) * 0.09 * amount);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const d = Math.min(x, y, w - 1 - x, h - 1 - y);
        if (d >= frameW) return [r, g, b];
        const t = d / frameW;
        const bevel = t < 0.18 ? 0.55 : t > 0.82 ? 1.25 : 0.9 + Math.sin(t * Math.PI) * 0.25;
        const corner = Math.min(x, w - 1 - x) < frameW && Math.min(y, h - 1 - y) < frameW;
        const base: [number, number, number] = corner ? [150, 110, 45] : [120, 84, 38];
        return [base[0] * bevel, base[1] * bevel, base[2] * bevel];
      });
    }
    case 'tree': {
      const out = Buffer.from(src);
      const rand = rng(seed);
      const drawDisc = (
        x: number,
        y: number,
        rad: number,
        col: [number, number, number],
        alpha: number,
      ) => {
        for (let yy = Math.floor(y - rad); yy <= y + rad; yy++)
          for (let xx = Math.floor(x - rad); xx <= x + rad; xx++) {
            if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
            if (Math.hypot(xx - x, yy - y) > rad) continue;
            const i = (yy * w + xx) * 4;
            for (let c = 0; c < 3; c++)
              out[i + c] = clamp(out[i + c]! * (1 - alpha) + col[c] * alpha);
          }
      };
      const branch = (
        x: number,
        y: number,
        angle: number,
        len: number,
        widthPx: number,
        depth: number,
      ) => {
        const x2 = x + Math.cos(angle) * len;
        const y2 = y + Math.sin(angle) * len;
        const steps = Math.max(2, Math.round(len));
        for (let s = 0; s <= steps; s++)
          drawDisc(
            x + ((x2 - x) * s) / steps,
            y + ((y2 - y) * s) / steps,
            Math.max(0.6, widthPx / 2),
            [74, 52, 34],
            0.95,
          );
        if (depth <= 0 || len < 4) {
          for (let i = 0; i < 5; i++)
            drawDisc(
              x2 + (rand() * 2 - 1) * len * 0.5,
              y2 + (rand() * 2 - 1) * len * 0.5,
              len * 0.32,
              [52, 116, 44],
              0.75,
            );
          return;
        }
        const n = 2 + (rand() > 0.6 ? 1 : 0);
        for (let i = 0; i < n; i++)
          branch(
            x2,
            y2,
            angle + (rand() * 2 - 1) * 0.55,
            len * (0.68 + rand() * 0.14),
            widthPx * 0.68,
            depth - 1,
          );
      };
      branch(cx, cy, -Math.PI / 2, h * 0.3 * amount, Math.max(2, w * 0.02), 6);
      return out;
    }
    case 'extrude': {
      const cell = Math.max(4, Math.round(p.cellSize ?? 12));
      const depth = Math.max(1, Math.round(cell * 0.45 * amount));
      const shifted = remap(src, w, h, (x, y) => [x - depth, y - depth]);
      return mapPixels(shifted, w, h, (r, g, b, x, y) => {
        const lx = x % cell;
        const ly = y % cell;
        if (lx < depth && ly >= depth) return [r * 0.55, g * 0.55, b * 0.55];
        if (ly < depth && lx >= depth) return [r * 1.2, g * 1.2, b * 1.2];
        if (lx < 1 || ly < 1) return [r * 0.4, g * 0.4, b * 0.4];
        return [r, g, b];
      });
    }
    case 'oil-paint': {
      const smeared = smear(posterize(src, w, h, 14), w, h, 25, radius * 2);
      return saturate(smeared, w, h, 1.15);
    }
    case 'tiles': {
      const cell = Math.max(4, Math.round(p.cellSize ?? 16));
      const rand = rng(seed);
      const offsets = new Map<number, number>();
      const shifted = remap(src, w, h, (x, y) => {
        const row = Math.floor(y / cell);
        if (!offsets.has(row)) offsets.set(row, Math.round((rand() * 2 - 1) * cell * 0.4 * amount));
        return [x + offsets.get(row)!, y];
      });
      return cellBorders(shifted, w, h, cell, [30, 30, 30], 2);
    }
    case 'hsb-hsl':
      return mapPixels(src, w, h, (r, g, b) => {
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        const d = mx - mn;
        let hue = 0;
        if (d) {
          if (mx === r) hue = ((g - b) / d) % 6;
          else if (mx === g) hue = (b - r) / d + 2;
          else hue = (r - g) / d + 4;
          hue *= 60;
          if (hue < 0) hue += 360;
        }
        const sat = mx ? (d / mx) * 255 : 0;
        const out: [number, number, number] = [(hue / 360) * 255, sat, mx];
        return [
          r * (1 - amount) + out[0] * amount,
          g * (1 - amount) + out[1] * amount,
          b * (1 - amount) + out[2] * amount,
        ];
      });
    // --- Artistic ---
    case 'coloured-pencil': {
      const edges = edgeField(src, w, h);
      const base = paperize(saturate(posterize(src, w, h, 12), w, h, 0.8), w, h, seed, 0.35);
      return mapPixels(base, w, h, (r, g, b, x, y) => {
        const e = edges[y * w + x]!;
        return [r * (1 - e * 0.7) + 40 * e, g * (1 - e * 0.7) + 36 * e, b * (1 - e * 0.7) + 30 * e];
      });
    }
    case 'cutout':
      return posterize(boxBlur(src, w, h, radius), w, h, 4);
    case 'dry-brush': {
      const rand = rng(seed);
      const speckle = new Float32Array(w * h);
      for (let i = 0; i < speckle.length; i++) speckle[i] = rand();
      return mapPixels(posterize(src, w, h, 6), w, h, (r, g, b, x, y) => {
        const l = lum(r, g, b) / 255;
        const dry = speckle[y * w + x]! > 0.55 + l * 0.4 ? 0.55 : 0;
        return [r + (245 - r) * dry, g + (240 - g) * dry, b + (230 - b) * dry];
      });
    }
    case 'film-grain': {
      const rand = rng(seed);
      const blurred = boxBlur(src, w, h, 1);
      return mapPixels(blurred, w, h, (r, g, b) => {
        const n = (rand() * 2 - 1) * 42 * amount;
        const curve = (v: number) => clamp(((v / 255 - 0.5) * 1.12 + 0.5) * 255 + n);
        return [curve(r), curve(g), curve(b)];
      });
    }
    case 'fresco':
      return paperize(
        saturate(posterize(boxBlur(src, w, h, 2), w, h, 8), w, h, 1.2),
        w,
        h,
        seed,
        0.45,
      );
    case 'neon-glow': {
      const edges = edgeField(boxBlur(src, w, h, 1), w, h);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const e = Math.min(1, edges[y * w + x]! * 2.2) * amount;
        return [r * 0.35 + e * 60, g * 0.35 + e * 230, b * 0.35 + e * 255];
      });
    }
    case 'paint-daubs': {
      const cell = Math.max(3, Math.round(radius * 2));
      const averaged = cellAverage(src, w, h, cell, seed);
      return mapPixels(averaged, w, h, (r, g, b, x, y) => {
        const lx = (x % cell) - cell / 2;
        const ly = (y % cell) - cell / 2;
        const outside = Math.hypot(lx, ly) > cell / 2;
        const i = (y * w + x) * 4;
        return outside ? [src[i]!, src[i + 1]!, src[i + 2]!] : [r, g, b];
      });
    }
    case 'palette-knife':
      return smear(posterize(src, w, h, 6), w, h, 0, radius * 3);
    case 'plastic-wrap': {
      const relief = embossGray(boxBlur(src, w, h, radius), w, h, 135, 1.6);
      return mapPixels(saturate(src, w, h, 1.2), w, h, (r, g, b, x, y) => {
        const i = (y * w + x) * 4;
        const shine = Math.max(0, relief[i]! - 150) * amount;
        return [r + shine, g + shine, b + shine];
      });
    }
    case 'poster-edges': {
      const edges = edgeField(src, w, h);
      return mapPixels(posterize(src, w, h, 5), w, h, (r, g, b, x, y) => {
        const e = edges[y * w + x]! > 0.22 ? 0.08 : 1;
        return [r * e, g * e, b * e];
      });
    }
    case 'rough-pastels':
      return paperize(posterize(src, w, h, 8), w, h, seed, 0.7);
    case 'smudge-stick': {
      const edges = edgeField(src, w, h);
      const smeared = smear(posterize(src, w, h, 10), w, h, p.angle ?? 45, radius * 2.5);
      return mapPixels(smeared, w, h, (r, g, b, x, y) => {
        const e = 1 - edges[y * w + x]! * 0.55;
        return [r * e, g * e, b * e];
      });
    }
    case 'sponge': {
      const field = noiseField(seed, 5);
      return mapPixels(saturate(src, w, h, 1.45), w, h, (r, g, b, x, y) => {
        const n = 0.8 + field(x / w, y / h) * 0.45;
        return [r * n, g * n, b * n];
      });
    }
    case 'underpainting':
      return paperize(posterize(boxBlur(src, w, h, radius), w, h, 7), w, h, seed, 0.55);
    case 'watercolour': {
      const edges = edgeField(src, w, h);
      const base = paperize(posterize(boxBlur(src, w, h, radius), w, h, 9), w, h, seed, 0.3);
      return mapPixels(saturate(base, w, h, 1.1), w, h, (r, g, b, x, y) => {
        const e = 1 - edges[y * w + x]! * 0.45;
        return [r * e + 12, g * e + 12, b * e + 14];
      });
    }
    // --- Brush Strokes ---
    case 'accented-edges': {
      const edges = edgeField(src, w, h);
      return mapPixels(saturate(src, w, h, 1.3), w, h, (r, g, b, x, y) => {
        const e = Math.min(1, edges[y * w + x]! * 1.8) * amount;
        return [r + (255 - r) * e, g + (255 - g) * e, b + (255 - b) * e];
      });
    }
    case 'angled-strokes':
      return posterize(smear(src, w, h, p.angle ?? 45, radius * 2.5), w, h, 12);
    case 'crosshatch': {
      const base = posterize(src, w, h, 10);
      return mapPixels(base, w, h, (r, g, b, x, y) => {
        const l = lum(r, g, b) / 255;
        const hatch1 = (x + y) % 5 === 0 && l < 0.65;
        const hatch2 = (x - y + h * 2) % 5 === 0 && l < 0.4;
        const f = hatch1 || hatch2 ? 0.45 : 1;
        return [r * f, g * f, b * f];
      });
    }
    case 'dark-strokes': {
      const smeared = smear(src, w, h, p.angle ?? 30, radius * 2);
      return mapPixels(smeared, w, h, (r, g, b) => {
        const l = lum(r, g, b) / 255;
        const f = l < 0.5 ? 0.55 + l * 0.7 : 1.05;
        return [r * f, g * f, b * f];
      });
    }
    case 'ink-outlines': {
      const edges = edgeField(src, w, h);
      return mapPixels(posterize(saturate(src, w, h, 1.25), w, h, 8), w, h, (r, g, b, x, y) => {
        const e = edges[y * w + x]! > 0.16 ? 0.05 : 1;
        return [r * e, g * e, b * e];
      });
    }
    case 'spatter': {
      const field = noiseField(seed, 5);
      const displaced = remap(src, w, h, (x, y) => {
        const n = field(x / w, y / h);
        return n > 0.62
          ? [x + (n - 0.62) * radius * 14 * amount, y + (field(y / h, x / w) - 0.5) * radius * 6]
          : [x, y];
      });
      return posterize(displaced, w, h, 12);
    }
    case 'sprayed-strokes': {
      const rand = rng(seed);
      const smeared = smear(src, w, h, p.angle ?? 60, radius * 2, seed);
      return mapPixels(smeared, w, h, (r, g, b) => {
        const n = (rand() * 2 - 1) * 26 * amount;
        return [r + n, g + n, b + n];
      });
    }
    case 'sumi-e': {
      const edges = edgeField(src, w, h);
      const gray = mapPixels(boxBlur(src, w, h, 2), w, h, (r, g, b) => {
        const l = lum(r, g, b);
        const wash = Math.round((l / 255) * 4) * (255 / 4);
        return [wash, wash, wash * 0.98];
      });
      return mapPixels(gray, w, h, (r, g, b, x, y) => {
        const e = 1 - Math.min(1, edges[y * w + x]! * 2) * 0.85;
        return [r * e, g * e, b * e];
      });
    }
    // --- Sketch ---
    case 'bas-relief': {
      const relief = embossGray(src, w, h, p.angle ?? 135, 1.1);
      return blendField(src, relief, w, h, () => 0.75 * amount);
    }
    case 'chalk-charcoal': {
      const field = noiseField(seed, 5);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const l = lum(r, g, b) / 255;
        const grain = (field(x / w, y / h) - 0.5) * 60;
        const v = l > 0.55 ? 200 + grain : 45 + l * 90 + grain;
        return [v, v * 0.98, v * 0.94];
      });
    }
    case 'charcoal': {
      const smeared = smear(src, w, h, 80, radius * 1.5, seed);
      return paperize(
        mapPixels(smeared, w, h, (r, g, b) => {
          const l = lum(r, g, b);
          const v = Math.round((l / 255) * 6) * (255 / 6);
          return [v, v, v];
        }),
        w,
        h,
        seed,
        0.5,
      );
    }
    case 'chrome': {
      const blurred = boxBlur(src, w, h, radius);
      return mapPixels(blurred, w, h, (r, g, b) => {
        const l = lum(r, g, b) / 255;
        const v = (Math.sin(l * Math.PI * 2.4) * 0.5 + 0.5) * 255;
        return [v * 0.92, v * 0.97, v * 1.05];
      });
    }
    case 'conte-crayon': {
      const edges = edgeField(src, w, h);
      const base = paperize(
        mapPixels(src, w, h, (r, g, b) => {
          const l = lum(r, g, b);
          return [l * 1.05 + 24, l * 0.82 + 12, l * 0.6];
        }),
        w,
        h,
        seed,
        0.6,
      );
      return mapPixels(base, w, h, (r, g, b, x, y) => {
        const e = 1 - edges[y * w + x]! * 0.6;
        return [r * e, g * e, b * e];
      });
    }
    case 'graphic-pen':
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const l = lum(r, g, b) / 255;
        const spacing = 2 + Math.round(l * 6);
        const line = (x + y) % spacing === 0;
        const v = line ? 35 : 242;
        return [v, v, v * 0.97];
      });
    case 'halftone-pattern': {
      const cell = Math.max(3, p.cellSize ?? 6);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const l = lum(r, g, b) / 255;
        const u = (x % cell) - cell / 2;
        const v = (y % cell) - cell / 2;
        const dotR = (cell / 2) * Math.sqrt(1 - l) * amount;
        const out = Math.hypot(u, v) < dotR ? 30 : 245;
        return [out, out, out];
      });
    }
    case 'note-paper': {
      const relief = embossGray(src, w, h, 135, 0.8);
      return paperize(
        mapPixels(relief, w, h, (r, g, b) => [r + 26, g + 18, b - 6]),
        w,
        h,
        seed,
        0.35,
      );
    }
    case 'photocopy': {
      const blurred = boxBlur(src, w, h, radius);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const i = (y * w + x) * 4;
        const local = lum(blurred[i]!, blurred[i + 1]!, blurred[i + 2]!);
        const v = lum(r, g, b) < local - 14 ? 25 : 248;
        return [v, v, v];
      });
    }
    case 'plaster': {
      const relief = embossGray(boxBlur(src, w, h, 2), w, h, p.angle ?? 120, 1.9);
      return mapPixels(relief, w, h, (r, g, b) => [r + 14, g + 10, b + 2]);
    }
    case 'reticulation': {
      const field = noiseField(seed, 5);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const clump = field(x / w, y / h);
        const n = clump > 0.58 ? 0.45 : 0.85 + clump * 0.4;
        const l = lum(r, g, b);
        const v = l * n * amount + l * (1 - amount);
        return [v, v, v];
      });
    }
    case 'stamp': {
      const blurred = boxBlur(src, w, h, radius);
      return mapPixels(blurred, w, h, (r, g, b) => {
        const v = lum(r, g, b) > 140 ? 246 : 28;
        return [v, v, v * 0.96];
      });
    }
    case 'torn-edges': {
      const field = noiseField(seed, 5);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const l = lum(r, g, b) / 255 + (field(x / w, y / h) - 0.5) * 0.45;
        const v = l > 0.52 ? 244 : 32;
        return [v, v, v];
      });
    }
    case 'water-paper': {
      const field = noiseField(seed, 4);
      const warped = remap(boxBlur(src, w, h, radius), w, h, (x, y) => [
        x + (field(x / w, y / h) - 0.5) * 14 * amount,
        y + (field(y / h, x / w) - 0.5) * 14 * amount,
      ]);
      return mapPixels(warped, w, h, (r, g, b) => [r * 0.82 + 46, g * 0.82 + 46, b * 0.82 + 50]);
    }
    // --- Texture ---
    case 'craquelure': {
      const cell = Math.max(4, Math.round(p.cellSize ?? 12));
      const field = noiseField(seed, 4);
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const warp = (field(x / w, y / h) - 0.5) * cell * 0.7;
        const crack = (x + warp) % cell < 1.4 || (y - warp) % cell < 1.4;
        const f = crack ? 0.35 : 1.04;
        return [r * f, g * f, b * f];
      });
    }
    case 'grain': {
      const rand = rng(seed);
      return mapPixels(src, w, h, (r, g, b) => {
        const n = (rand() * 2 - 1) * 52 * amount;
        return [r + n, g + n, b + n];
      });
    }
    case 'mosaic-tiles': {
      const cell = Math.max(4, Math.round(p.cellSize ?? 12));
      return cellBorders(cellAverage(src, w, h, cell, seed), w, h, cell, [52, 50, 48], 2);
    }
    case 'patchwork': {
      const cell = Math.max(4, Math.round(p.cellSize ?? 12));
      const patched = cellAverage(posterize(src, w, h, 10), w, h, cell, seed);
      return cellBorders(patched, w, h, cell, [24, 24, 24], 1, true);
    }
    case 'stained-glass': {
      const cell = Math.max(4, Math.round(p.cellSize ?? 12));
      const glass = saturate(cellAverage(src, w, h, cell, seed), w, h, 1.35);
      return cellBorders(glass, w, h, cell, [16, 16, 18], 2);
    }
    case 'texturizer': {
      const cell = Math.max(2, Math.round(p.cellSize ?? 8));
      return mapPixels(src, w, h, (r, g, b, x, y) => {
        const weave =
          ((Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0 ? 1.12 : 0.88) *
          (0.94 + 0.12 * Math.sin((x / cell) * Math.PI));
        const n = 1 + (weave - 1) * amount;
        return [r * n, g * n, b * n];
      });
    }
    // --- Workspaces (one-shot filter forms) ---
    case 'adaptive-wide-angle': {
      const maxR = Math.hypot(w, h) / 2;
      return remap(src, w, h, (x, y) => {
        const dx = x - w / 2;
        const dy = y - h / 2;
        const r2 = (dx * dx + dy * dy) / (maxR * maxR);
        const scale = 1 - 0.22 * amount * r2;
        return [w / 2 + dx * scale, h / 2 + dy * scale];
      });
    }
    case 'camera-raw-filter': {
      const blurred = boxBlur(src, w, h, radius * 2);
      const clarity = mapPixels(src, w, h, (r, g, b, x, y) => {
        const i = (y * w + x) * 4;
        return [
          r + (r - blurred[i]!) * 0.7 * amount,
          g + (g - blurred[i + 1]!) * 0.7 * amount,
          b + (b - blurred[i + 2]!) * 0.7 * amount,
        ];
      });
      return saturate(clarity, w, h, 1.18);
    }
    case 'lens-correction': {
      const maxR = Math.hypot(w, h) / 2;
      const corrected = remap(src, w, h, (x, y) => {
        const dx = x - w / 2;
        const dy = y - h / 2;
        const r2 = (dx * dx + dy * dy) / (maxR * maxR);
        const scale = 1 + 0.16 * amount * r2;
        return [w / 2 + dx * scale, h / 2 + dy * scale];
      });
      return mapPixels(corrected, w, h, (r, g, b, x, y) => {
        const d = Math.hypot(x - w / 2, y - h / 2) / maxR;
        const lift = 1 + d * d * 0.28 * amount; // vignette correction
        const ca = Math.round(d * 2 * amount);
        const ri = (y * w + Math.max(0, Math.min(w - 1, x + ca))) * 4;
        const bi = (y * w + Math.max(0, Math.min(w - 1, x - ca))) * 4;
        return [corrected[ri]! * lift, g * lift, corrected[bi + 2]! * lift];
      });
    }
    case 'liquify': {
      const maxR = Math.max(w, h) * 0.42;
      return remap(src, w, h, (x, y) => {
        const dx = x - cx;
        const dy = y - cy;
        const d = Math.hypot(dx, dy);
        if (d >= maxR) return [x, y];
        const pull = 1 - 0.38 * amount * Math.cos((d / maxR) * Math.PI * 0.5) ** 2;
        return [cx + dx * pull, cy + dy * pull];
      });
    }
    case 'vanishing-point':
      return remap(src, w, h, (x, y) => {
        const t = y / Math.max(1, h - 1);
        const scale = 1 + (0.55 - t) * 0.7 * amount;
        return [w / 2 + (x - w / 2) * scale, y + (t - 0.5) * h * 0.12 * amount];
      });
  }
}
