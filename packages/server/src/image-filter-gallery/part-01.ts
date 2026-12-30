import { clonePixels, type PixelData, quantizer } from '../image-depth';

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

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

export function rng(seed: number) {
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
export function noiseField(seed: number, octaves = 4) {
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

export function sample(src: PixelData, w: number, h: number, x: number, y: number, out: number[]) {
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

export function remap(
  src: PixelData,
  w: number,
  h: number,
  map: (x: number, y: number) => [number, number],
): PixelData {
  const q = quantizer(src);
  const out = clonePixels(src);
  const px = [0, 0, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [sx, sy] = map(x, y);
      sample(src, w, h, sx, sy, px);
      const i = (y * w + x) * 4;
      for (let c = 0; c < 4; c++) out[i + c] = q(px[c]!);
    }
  return out;
}

/** Separable box blur, RGB only (alpha preserved). */
export function boxBlur(src: PixelData, w: number, h: number, radius: number): PixelData {
  const q = quantizer(src);
  const r = Math.max(1, Math.min(64, Math.round(radius)));
  const tmp = clonePixels(src);
  const out = clonePixels(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++)
          sum += src[(y * w + Math.max(0, Math.min(w - 1, x + k))) * 4 + c]!;
        tmp[i + c] = q(sum / (2 * r + 1));
      }
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let sum = 0;
        for (let k = -r; k <= r; k++)
          sum += tmp[(Math.max(0, Math.min(h - 1, y + k)) * w + x) * 4 + c]!;
        out[i + c] = q(sum / (2 * r + 1));
      }
    }
  return out;
}

/** Blend src toward other by a per-pixel weight field (0..1). */
export function blendField(
  src: PixelData,
  other: PixelData,
  w: number,
  h: number,
  weight: (x: number, y: number, i: number) => number,
): PixelData {
  const q = quantizer(src);
  const out = clonePixels(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = clamp01(weight(x, y, i));
      for (let c = 0; c < 3; c++) out[i + c] = q(src[i + c]! * (1 - a) + other[i + c]! * a);
    }
  return out;
}

export function mapPixels(
  src: PixelData,
  w: number,
  h: number,
  fn: (r: number, g: number, b: number, x: number, y: number) => [number, number, number],
): PixelData {
  const q = quantizer(src);
  const out = clonePixels(src);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const [r, g, b] = fn(src[i]!, src[i + 1]!, src[i + 2]!, x, y);
      out[i] = q(r);
      out[i + 1] = q(g);
      out[i + 2] = q(b);
    }
  return out;
}

export const posterize = (src: PixelData, w: number, h: number, levels: number) =>
  mapPixels(src, w, h, (r, g, b) => {
    const q = (v: number) => Math.round((v / 255) * (levels - 1)) * (255 / (levels - 1));
    return [q(r), q(g), q(b)];
  });

export const saturate = (src: PixelData, w: number, h: number, factor: number) =>
  mapPixels(src, w, h, (r, g, b) => {
    const l = lum(r, g, b);
    return [l + (r - l) * factor, l + (g - l) * factor, l + (b - l) * factor];
  });

/** Sobel edge magnitude of luminance, 0..~1 per pixel. */
export function edgeField(src: PixelData, w: number, h: number): Float32Array {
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
export function smear(
  src: PixelData,
  w: number,
  h: number,
  angleDeg: number,
  length: number,
  seed = 0,
): PixelData {
  const q = quantizer(src);
  const rad = (angleDeg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const steps = Math.max(2, Math.round(length));
  const rand = seed ? rng(seed) : null;
  const jitter = new Float32Array(w * h);
  if (rand) for (let i = 0; i < jitter.length; i++) jitter[i] = (rand() * 2 - 1) * length * 0.4;
  const out = clonePixels(src);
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
      for (let c = 0; c < 3; c++) out[i + c] = q(acc[c]! / steps);
    }
  return out;
}

/** Paper/canvas grain multiply from a seeded field. */
export function paperize(
  src: PixelData,
  w: number,
  h: number,
  seed: number,
  strength: number,
): PixelData {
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
export function cellAverage(
  src: PixelData,
  w: number,
  h: number,
  cell: number,
  jitterSeed = 0,
): PixelData {
  const q = quantizer(src);
  const size = Math.max(2, Math.round(cell));
  const out = clonePixels(src);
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
          out[i] = q((r / n) * shade);
          out[i + 1] = q((g / n) * shade);
          out[i + 2] = q((b / n) * shade);
        }
    }
  return out;
}

/** Darken/lighten cell borders (leading, grout, cracks, stitching). */
export function cellBorders(
  src: PixelData,
  w: number,
  h: number,
  cell: number,
  border: [number, number, number],
  widthPx = 1,
  dashed = false,
): PixelData {
  const size = Math.max(2, Math.round(cell));
  return mapPixels(src, w, h, (r, g, b, x, y) => {
    const onEdge = x % size < widthPx || y % size < widthPx;
    if (!onEdge) return [r, g, b];
    if (dashed && (x + y) % 6 >= 3) return [r, g, b];
    return border;
  });
}

export function embossGray(
  src: PixelData,
  w: number,
  h: number,
  angleDeg: number,
  strength: number,
): PixelData {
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
