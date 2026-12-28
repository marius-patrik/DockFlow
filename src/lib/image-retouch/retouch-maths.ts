/**
 * Image slice 36 (§51): pure retouching & repair maths over RGB
 * triples (0–255 floats) and small pixel grids. Server probes and
 * unit tests share these; the panel never computes.
 */

export interface RetouchRgb {
  r: number;
  g: number;
  b: number;
}
export interface RetouchPoint {
  x: number;
  y: number;
}

export const clampRetouch = (value: number) => Math.min(255, Math.max(0, value));
export const retouchLuminance = (rgb: RetouchRgb) =>
  0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b;
export function mixRetouchRgb(a: RetouchRgb, b: RetouchRgb, t: number): RetouchRgb {
  const k = Math.min(1, Math.max(0, t));
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}
const clampedRgb = (rgb: RetouchRgb): RetouchRgb => ({
  r: clampRetouch(rgb.r),
  g: clampRetouch(rgb.g),
  b: clampRetouch(rgb.b),
});

/** Deterministic PRNG (mulberry32) for create-texture synthesis. */
export function retouchRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* --- Spot healing --- */

export function annulusStats(samples: RetouchRgb[]): { mean: RetouchRgb; std: RetouchRgb } {
  const n = Math.max(1, samples.length);
  const mean = {
    r: samples.reduce((sum, s) => sum + s.r, 0) / n,
    g: samples.reduce((sum, s) => sum + s.g, 0) / n,
    b: samples.reduce((sum, s) => sum + s.b, 0) / n,
  };
  const variance = (pick: (s: RetouchRgb) => number, centre: number) =>
    samples.reduce((sum, s) => sum + (pick(s) - centre) ** 2, 0) / n;
  return {
    mean,
    std: {
      r: Math.sqrt(variance((s) => s.r, mean.r)),
      g: Math.sqrt(variance((s) => s.g, mean.g)),
      b: Math.sqrt(variance((s) => s.b, mean.b)),
    },
  };
}

/** Proximity match: fill with the surrounding annulus mean. */
export const proximityMatch = (samples: RetouchRgb[]): RetouchRgb => annulusStats(samples).mean;

/** Create texture: seeded noise matched to annulus mean/std. */
export function createTexturePixel(samples: RetouchRgb[], seed: number, index: number): RetouchRgb {
  const { mean, std } = annulusStats(samples);
  const rng = retouchRng(seed + index * 7919);
  const noise = () => (rng() * 2 - 1) * Math.sqrt(3); // unit-variance uniform
  return clampedRgb({
    r: mean.r + noise() * std.r,
    g: mean.g + noise() * std.g,
    b: mean.b + noise() * std.b,
  });
}

/** Border continuity: mean per-channel distance, lower is better. */
export function borderContinuityScore(candidate: RetouchRgb[], border: RetouchRgb[]): number {
  const n = Math.min(candidate.length, border.length);
  if (n === 0) return Number.POSITIVE_INFINITY;
  let total = 0;
  for (let i = 0; i < n; i++) {
    const c = candidate[i]!;
    const b = border[i]!;
    total += (Math.abs(c.r - b.r) + Math.abs(c.g - b.g) + Math.abs(c.b - b.b)) / 3;
  }
  return total / n;
}

export function pickBestCandidate(candidates: RetouchRgb[][], border: RetouchRgb[]): number {
  let best = -1;
  let bestScore = Number.POSITIVE_INFINITY;
  candidates.forEach((candidate, index) => {
    const score = borderContinuityScore(candidate, border);
    if (score < bestScore) {
      bestScore = score;
      best = index;
    }
  });
  return best;
}

/* --- Healing brush / patch --- */

/**
 * Two-band diffusion: source high-frequency texture (source minus
 * its blur) laid over destination low-frequency colour.
 */
export function healingDiffusion(
  source: RetouchRgb,
  sourceBlur: RetouchRgb,
  destBlur: RetouchRgb,
): RetouchRgb {
  return clampedRgb({
    r: destBlur.r + (source.r - sourceBlur.r),
    g: destBlur.g + (source.g - sourceBlur.g),
    b: destBlur.b + (source.b - sourceBlur.b),
  });
}

/** Aligned healing/clone keeps the source offset across strokes. */
export function alignedSourcePoint(
  anchor: RetouchPoint,
  strokeStart: RetouchPoint,
  point: RetouchPoint,
  aligned: boolean,
): RetouchPoint {
  if (!aligned) return { ...anchor };
  return {
    x: anchor.x + (point.x - strokeStart.x),
    y: anchor.y + (point.y - strokeStart.y),
  };
}

export type PatchMode = 'source' | 'destination';
export function patchDirection(mode: PatchMode): { readFrom: string; writeTo: string } {
  return mode === 'source'
    ? { readFrom: 'destination-area', writeTo: 'selection' }
    : { readFrom: 'selection', writeTo: 'destination-area' };
}

export interface PatchAdaptOptions {
  /** 0–100: weight of destination-colour texture adaptation. */
  structure: number;
  /** 0–100: shift patch colour toward destination mean. */
  colour: number;
  /** Texture only: destination colour fully preserved. */
  transparent: boolean;
}

export function patchAdapt(
  patch: RetouchRgb,
  patchBlur: RetouchRgb,
  destBlur: RetouchRgb,
  options: PatchAdaptOptions,
): RetouchRgb {
  const textured = healingDiffusion(patch, patchBlur, destBlur);
  if (options.transparent) return textured;
  const colourShift = options.colour / 100;
  const coloured = clampedRgb({
    r: patch.r + (destBlur.r - patchBlur.r) * colourShift,
    g: patch.g + (destBlur.g - patchBlur.g) * colourShift,
    b: patch.b + (destBlur.b - patchBlur.b) * colourShift,
  });
  return mixRetouchRgb(coloured, textured, options.structure / 100);
}

/* --- Content-aware move / fill --- */

export interface ContentAwareMoveResult {
  hole: RetouchRgb;
  placed: RetouchRgb;
}

export function contentAwareMove(
  original: RetouchRgb,
  holeFill: RetouchRgb,
  moved: RetouchRgb,
  destination: RetouchRgb,
  options: { mode: 'move' | 'extend'; structure: number; colour: number },
): ContentAwareMoveResult {
  const adapt = (options.structure + options.colour) / 200;
  return {
    hole: options.mode === 'move' ? holeFill : original,
    placed: mixRetouchRgb(moved, destination, adapt * 0.5),
  };
}

export const SAMPLING_AREA_MODES = ['rectangular', 'custom', 'object'] as const;
export type SamplingAreaMode = (typeof SAMPLING_AREA_MODES)[number];
export const OUTPUT_TARGETS = ['current-layer', 'new-layer', 'duplicate-layer'] as const;
export type OutputTarget = (typeof OUTPUT_TARGETS)[number];

export interface CafTransform {
  rotationDeg: number;
  scale: number;
  mirror: boolean;
}

/** Candidate transforms CAF tries under rotation/scale/mirror settings. */
export function cafCandidateTransforms(options: {
  rotationAdaptation: boolean;
  scale: boolean;
  mirror: boolean;
}): CafTransform[] {
  const rotations = options.rotationAdaptation ? [0, 90, 180, 270] : [0];
  const scales = options.scale ? [0.5, 1, 2] : [1];
  const mirrors = options.mirror ? [false, true] : [false];
  const out: CafTransform[] = [];
  for (const rotationDeg of rotations)
    for (const scale of scales) for (const mirror of mirrors) out.push({ rotationDeg, scale, mirror });
  return out;
}

export function outputTargetPlan(target: OutputTarget): {
  createsLayer: boolean;
  duplicatesLayer: boolean;
  destructive: boolean;
} {
  return {
    createsLayer: target === 'new-layer',
    duplicatesLayer: target === 'duplicate-layer',
    destructive: target === 'current-layer',
  };
}

/* --- Clone stamp --- */

export interface CloneSourceTransform {
  offset: RetouchPoint;
  scale: number;
  rotationDeg: number;
  flipHorizontal: boolean;
  flipVertical: boolean;
}

/** Map a destination point to its clone-source point. */
export function cloneSourcePoint(point: RetouchPoint, transform: CloneSourceTransform): RetouchPoint {
  const flipped = {
    x: transform.flipHorizontal ? -point.x : point.x,
    y: transform.flipVertical ? -point.y : point.y,
  };
  const scaled = { x: flipped.x * transform.scale, y: flipped.y * transform.scale };
  const radians = (transform.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: scaled.x * cos - scaled.y * sin + transform.offset.x,
    y: scaled.x * sin + scaled.y * cos + transform.offset.y,
  };
}

export interface SampleLayer {
  kind: 'pixel' | 'adjustment' | 'type' | 'shape';
  visible: boolean;
  opacity: number; // 0–1
  colour: RetouchRgb;
}
export type SampleMode = 'current' | 'current-and-below' | 'all';

/** Composite the layers a clone/healing sample reads, bottom-up. */
export function sampleLayers(
  layers: SampleLayer[],
  activeIndex: number,
  mode: SampleMode,
  ignoreAdjustmentLayers: boolean,
): RetouchRgb {
  const selected = layers.filter((layer, index) => {
    if (!layer.visible) return false;
    if (ignoreAdjustmentLayers && layer.kind === 'adjustment') return false;
    if (mode === 'current') return index === activeIndex;
    if (mode === 'current-and-below') return index <= activeIndex;
    return true;
  });
  let result: RetouchRgb = { r: 0, g: 0, b: 0 };
  let covered = 0;
  for (const layer of selected) {
    const alpha = Math.min(1, Math.max(0, layer.opacity));
    result = mixRetouchRgb(result, layer.colour, covered === 0 ? 1 : alpha);
    covered += alpha;
  }
  return result;
}

export type CloneOverlayBlend = 'normal' | 'multiply' | 'screen';
export function cloneOverlay(
  base: RetouchRgb,
  overlay: RetouchRgb,
  opacity: number,
  blend: CloneOverlayBlend,
): RetouchRgb {
  const blended =
    blend === 'multiply'
      ? { r: (base.r * overlay.r) / 255, g: (base.g * overlay.g) / 255, b: (base.b * overlay.b) / 255 }
      : blend === 'screen'
        ? {
            r: 255 - ((255 - base.r) * (255 - overlay.r)) / 255,
            g: 255 - ((255 - base.g) * (255 - overlay.g)) / 255,
            b: 255 - ((255 - base.b) * (255 - overlay.b)) / 255,
          }
        : overlay;
  return mixRetouchRgb(base, blended, opacity);
}

/* --- Red eye --- */

/** Red-dominance score; pupils in flash photos score high. */
export const redEyeScore = (rgb: RetouchRgb) => rgb.r - Math.max(rgb.g, rgb.b);

export function redEyeFix(
  rgb: RetouchRgb,
  options: { pupilSize: number; darkenAmount: number },
): RetouchRgb {
  if (redEyeScore(rgb) < 60 || rgb.r < 1.5 * Math.max(rgb.g, rgb.b)) return rgb;
  const strength = Math.min(
    1,
    (options.darkenAmount / 100) * (0.5 + options.pupilSize / 200),
  );
  const target = (rgb.g + rgb.b) / 2;
  return { r: rgb.r + (target - rgb.r) * strength, g: rgb.g, b: rgb.b };
}

/* --- Blur / sharpen / smudge --- */

function windowPixels(
  grid: RetouchRgb[],
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
): RetouchRgb[] {
  const out: RetouchRgb[] = [];
  for (let y = Math.max(0, cy - radius); y <= Math.min(height - 1, cy + radius); y++)
    for (let x = Math.max(0, cx - radius); x <= Math.min(width - 1, cx + radius); x++)
      out.push(grid[y * width + x]!);
  return out;
}

export function boxBlurGrid(
  grid: RetouchRgb[],
  width: number,
  height: number,
  radius: number,
  strength: number,
): RetouchRgb[] {
  return grid.map((pixel, index) => {
    const cx = index % width;
    const cy = Math.floor(index / width);
    const blurred = annulusStats(windowPixels(grid, width, height, cx, cy, radius)).mean;
    return mixRetouchRgb(pixel, blurred, strength / 100);
  });
}

export function unsharpGrid(
  grid: RetouchRgb[],
  width: number,
  height: number,
  amount: number,
  protectDetailThreshold: number,
): RetouchRgb[] {
  const blurred = boxBlurGrid(grid, width, height, 1, 100);
  return grid.map((pixel, index) => {
    const detail = {
      r: pixel.r - blurred[index]!.r,
      g: pixel.g - blurred[index]!.g,
      b: pixel.b - blurred[index]!.b,
    };
    const magnitude = Math.max(Math.abs(detail.r), Math.abs(detail.g), Math.abs(detail.b));
    if (magnitude < protectDetailThreshold) return pixel;
    const k = amount / 100;
    return clampedRgb({
      r: pixel.r + detail.r * k,
      g: pixel.g + detail.g * k,
      b: pixel.b + detail.b * k,
    });
  });
}

export function smudgeStep(
  carried: RetouchRgb,
  pixel: RetouchRgb,
  options: { strength: number; fingerPainting: boolean; foreground: RetouchRgb },
): { pixel: RetouchRgb; carried: RetouchRgb } {
  const out = mixRetouchRgb(pixel, carried, options.strength / 100);
  return {
    pixel: out,
    carried: options.fingerPainting ? mixRetouchRgb(out, options.foreground, 0.5) : out,
  };
}

/* --- Dodge / burn / sponge --- */

export type DodgeBurnRange = 'shadows' | 'midtones' | 'highlights';

export function dodgeBurnRangeWeight(luminance: number, range: DodgeBurnRange): number {
  const t = luminance / 255;
  if (range === 'shadows') return Math.max(0, 1 - t * 2);
  if (range === 'highlights') return Math.max(0, t * 2 - 1);
  return 1 - Math.abs(t * 2 - 1);
}

export function dodgeBurn(
  rgb: RetouchRgb,
  options: {
    mode: 'dodge' | 'burn';
    range: DodgeBurnRange;
    exposure: number;
    protectTones: boolean;
  },
): RetouchRgb {
  const weight = dodgeBurnRangeWeight(retouchLuminance(rgb), options.range);
  const delta = (options.exposure / 100) * weight * (options.mode === 'dodge' ? 1 : -1);
  const factor = 1 + delta;
  const scaled = clampedRgb({ r: rgb.r * factor, g: rgb.g * factor, b: rgb.b * factor });
  if (!options.protectTones) return scaled;
  // Pull saturation back toward the original spread.
  const lum = retouchLuminance(scaled);
  return clampedRgb({
    r: lum + (scaled.r - lum) * 0.7,
    g: lum + (scaled.g - lum) * 0.7,
    b: lum + (scaled.b - lum) * 0.7,
  });
}

/** Airbrush build-up: repeated passes accumulate toward the limit. */
export function airbrushBuildUp(current: number, passes: number, rate: number): number {
  let value = current;
  for (let i = 0; i < passes; i++) value += (1 - value) * rate;
  return value;
}

export function sponge(
  rgb: RetouchRgb,
  options: { mode: 'saturate' | 'desaturate'; flow: number; vibrance: boolean },
): RetouchRgb {
  const mean = (rgb.r + rgb.g + rgb.b) / 3;
  const spread = Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b);
  const saturation = spread / 255;
  const weight = options.vibrance ? 1 - saturation : 1;
  const delta = (options.flow / 100) * weight * (options.mode === 'saturate' ? 1 : -1);
  const factor = Math.max(0, 1 + delta);
  return clampedRgb({
    r: mean + (rgb.r - mean) * factor,
    g: mean + (rgb.g - mean) * factor,
    b: mean + (rgb.b - mean) * factor,
  });
}

/* --- Dust / despeckle / reduce noise --- */

function medianChannel(pixels: RetouchRgb[], pick: (p: RetouchRgb) => number): number {
  const values = pixels.map(pick).sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)]!;
}

export function medianPixel(pixels: RetouchRgb[]): RetouchRgb {
  return {
    r: medianChannel(pixels, (p) => p.r),
    g: medianChannel(pixels, (p) => p.g),
    b: medianChannel(pixels, (p) => p.b),
  };
}

export function dustAndScratches(
  grid: RetouchRgb[],
  width: number,
  height: number,
  radius: number,
  threshold: number,
): RetouchRgb[] {
  return grid.map((pixel, index) => {
    const cx = index % width;
    const cy = Math.floor(index / width);
    const median = medianPixel(windowPixels(grid, width, height, cx, cy, radius));
    const diff = Math.max(
      Math.abs(pixel.r - median.r),
      Math.abs(pixel.g - median.g),
      Math.abs(pixel.b - median.b),
    );
    return diff > threshold ? median : pixel;
  });
}

export function despeckle(grid: RetouchRgb[], width: number, height: number): RetouchRgb[] {
  return grid.map((pixel, index) => {
    const cx = index % width;
    const cy = Math.floor(index / width);
    const window = windowPixels(grid, width, height, cx, cy, 1);
    const luminances = window.map(retouchLuminance);
    const range = Math.max(...luminances) - Math.min(...luminances);
    // Edge neighbourhoods stay untouched; flat areas get the median.
    return range > 60 ? pixel : medianPixel(window);
  });
}

export function reduceNoise(
  rgb: RetouchRgb,
  blurredEstimate: RetouchRgb,
  options: { strength: number; detail: number },
): RetouchRgb {
  const t = (options.strength / 100) * (1 - options.detail / 200);
  return mixRetouchRgb(rgb, blurredEstimate, t);
}

/* --- Sampling / output state --- */

export interface RemoveToolState {
  removeAfterEachStroke: boolean;
  pendingRemoval: boolean;
  strokesCompleted: number;
}

export function nextRemoveState(
  state: RemoveToolState,
  event: 'stroke-end' | 'apply' | 'toggle',
): RemoveToolState {
  if (event === 'toggle')
    return { ...state, removeAfterEachStroke: !state.removeAfterEachStroke };
  if (event === 'apply') return { ...state, pendingRemoval: false };
  return {
    ...state,
    strokesCompleted: state.strokesCompleted + 1,
    pendingRemoval: state.removeAfterEachStroke ? false : true,
  };
}
