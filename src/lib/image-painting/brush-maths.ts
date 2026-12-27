/**
 * Image slice 34 (§49): pure painting & brush maths — tip profile,
 * dab spacing, seeded dynamics/scattering/colour, texture + dual
 * brush, transfer build-up, pulled-string smoothing, symmetry,
 * mixer reservoir, eraser/bucket tolerance, gradient + pattern.
 * Deterministic: all jitter takes a seeded RNG so probes replay.
 */

export interface BrushPoint {
  x: number;
  y: number;
}
export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export const clamp01 = (value: number) => Math.max(0, Math.min(1, value));
const clamp255 = (value: number) => Math.max(0, Math.min(255, Math.round(value)));

/** mulberry32: small deterministic RNG, replayable across runs. */
export function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Normalised elliptical tip distance; flip X/Y mirrors the angle. */
export function tipDistance(input: {
  dx: number;
  dy: number;
  size: number;
  roundness?: number;
  angleDeg?: number;
  flipX?: boolean;
  flipY?: boolean;
}): number {
  const radius = Math.max(0.5, input.size / 2);
  const roundness = Math.max(0.01, Math.min(1, input.roundness ?? 1));
  const flip = (input.flipX ?? false) !== (input.flipY ?? false);
  const angle = ((input.angleDeg ?? 0) * (flip ? -1 : 1) * Math.PI) / 180;
  const cos = Math.cos(-angle);
  const sin = Math.sin(-angle);
  const localX = input.dx * cos - input.dy * sin;
  const localY = input.dx * sin + input.dy * cos;
  return Math.hypot(localX / radius, localY / (radius * roundness));
}

/** Tip alpha: full inside hardness, linear falloff to the edge. */
export function tipAlpha(input: {
  dx: number;
  dy: number;
  size: number;
  hardness: number;
  roundness?: number;
  angleDeg?: number;
  flipX?: boolean;
  flipY?: boolean;
  pencil?: boolean;
  wetEdges?: boolean;
}): number {
  const d = tipDistance(input);
  if (d > 1) return 0;
  if (input.pencil) return 1;
  const hardness = clamp01(input.hardness);
  let alpha = d <= hardness ? 1 : 1 - (d - hardness) / Math.max(0.01, 1 - hardness);
  if (input.wetEdges && d >= 0.8) alpha = clamp01(alpha * 1.3);
  return clamp01(alpha);
}

/** Dab centres along a polyline, spacing as % of brush diameter. */
export function dabPositions(
  points: BrushPoint[],
  size: number,
  spacingPercent: number,
): BrushPoint[] {
  if (!points.length) return [];
  const step = Math.max(1, (size * Math.max(1, spacingPercent)) / 100);
  const dabs: BrushPoint[] = [{ ...points[0]! }];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1]!;
    const to = points[i]!;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length === 0) continue;
    let travelled = step - carry;
    while (travelled <= length) {
      const t = travelled / length;
      dabs.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
      travelled += step;
    }
    carry = length - (travelled - step);
  }
  return dabs;
}

export type DynamicsControl = 'off' | 'fade' | 'pressure' | 'tilt' | 'rotation';

/** Control factor 0–1 scaling how strongly jitter applies. */
export function controlFactor(
  control: DynamicsControl,
  input: {
    pressure?: number;
    tilt?: number;
    rotation?: number;
    fadeIndex?: number;
    fadeSteps?: number;
  },
): number {
  switch (control) {
    case 'off':
      return 1;
    case 'fade': {
      const steps = Math.max(1, input.fadeSteps ?? 25);
      return clamp01(1 - (input.fadeIndex ?? 0) / steps);
    }
    case 'pressure':
      return clamp01(input.pressure ?? 1);
    case 'tilt':
      return clamp01(input.tilt ?? 0);
    case 'rotation':
      return clamp01(Math.abs(((input.rotation ?? 0) % 180) / 180));
  }
}

export function shapeDynamics(
  input: {
    size: number;
    angleDeg?: number;
    roundness?: number;
    sizeJitter?: number;
    angleJitter?: number;
    roundnessJitter?: number;
    minDiameterPercent?: number;
    minRoundnessPercent?: number;
    control?: number;
    flipXJitter?: boolean;
    flipYJitter?: boolean;
  },
  rng: () => number,
): { size: number; angleDeg: number; roundness: number; flipX: boolean; flipY: boolean } {
  const control = clamp01(input.control ?? 1);
  const sizeFactor = 1 - clamp01(input.sizeJitter ?? 0) * control * rng();
  const minSize = input.size * clamp01((input.minDiameterPercent ?? 0) / 100) || 1;
  const roundnessFactor = 1 - clamp01(input.roundnessJitter ?? 0) * control * rng();
  const minRoundness = Math.max(0.01, (input.minRoundnessPercent ?? 1) / 100);
  return {
    size: Math.max(minSize, input.size * sizeFactor),
    angleDeg:
      (input.angleDeg ?? 0) + (rng() * 2 - 1) * 180 * clamp01(input.angleJitter ?? 0) * control,
    roundness: Math.max(minRoundness, Math.min(1, (input.roundness ?? 1) * roundnessFactor)),
    flipX: (input.flipXJitter ?? false) && rng() < 0.5,
    flipY: (input.flipYJitter ?? false) && rng() < 0.5,
  };
}

export function scatterDabs(
  centre: BrushPoint,
  input: {
    size: number;
    scatterPercent: number;
    bothAxes?: boolean;
    count?: number;
    countJitter?: number;
  },
  rng: () => number,
): BrushPoint[] {
  const count = Math.max(
    1,
    Math.round((input.count ?? 1) * (1 - clamp01(input.countJitter ?? 0) * rng())),
  );
  const range = (input.size * Math.max(0, input.scatterPercent)) / 100;
  return Array.from({ length: count }, () => ({
    x: centre.x + (input.bothAxes ? (rng() * 2 - 1) * range : 0),
    y: centre.y + (rng() * 2 - 1) * range,
  }));
}

export type TextureMode =
  | 'multiply'
  | 'subtract'
  | 'darken'
  | 'overlay'
  | 'color-dodge'
  | 'color-burn'
  | 'linear-burn'
  | 'hard-mix'
  | 'height';

/** Texture modulation of tip alpha by a pattern value 0–1. */
export function textureAlpha(
  alpha: number,
  pattern: number,
  input: { mode: TextureMode; depth?: number; minDepth?: number; invert?: boolean },
): number {
  const depth = Math.max(clamp01(input.minDepth ?? 0), clamp01(input.depth ?? 1));
  const t = input.invert ? 1 - clamp01(pattern) : clamp01(pattern);
  const scaled = 1 - depth + depth * t;
  const a = clamp01(alpha);
  switch (input.mode) {
    case 'multiply':
      return clamp01(a * scaled);
    case 'subtract':
      return clamp01(a - depth * (1 - t));
    case 'darken':
      return Math.min(a, scaled);
    case 'overlay':
      return clamp01(a < 0.5 ? 2 * a * scaled : 1 - 2 * (1 - a) * (1 - scaled));
    case 'color-dodge':
      return scaled >= 1 ? 1 : clamp01(a / Math.max(0.01, 1 - depth * t));
    case 'color-burn':
      return scaled <= 0 ? 0 : clamp01(1 - (1 - a) / Math.max(0.01, scaled));
    case 'linear-burn':
      return clamp01(a + scaled - 1);
    case 'hard-mix':
      return a + scaled >= 1 ? 1 : 0;
    case 'height':
      return clamp01(a * (1 - depth + depth * t * t));
  }
}

/** Dual brush: second tip mask combined with the primary tip. */
export function dualBrushAlpha(
  primary: number,
  secondary: number,
  mode: 'multiply' | 'subtract' | 'darken' | 'overlay',
): number {
  const a = clamp01(primary);
  const b = clamp01(secondary);
  switch (mode) {
    case 'multiply':
      return a * b;
    case 'subtract':
      return clamp01(a - b);
    case 'darken':
      return Math.min(a, b);
    case 'overlay':
      return clamp01(a < 0.5 ? 2 * a * b : 1 - 2 * (1 - a) * (1 - b));
  }
}

export function rgbToHsl(colour: Rgb): { h: number; s: number; l: number } {
  const r = colour.r / 255;
  const g = colour.g / 255;
  const b = colour.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
  else if (max === g) h = ((b - r) / d + 2) * 60;
  else h = ((r - g) / d + 4) * 60;
  return { h, s, l };
}

export function hslToRgb(h: number, s: number, l: number): Rgb {
  const hue = (((h % 360) + 360) % 360) / 360;
  const sat = clamp01(s);
  const light = clamp01(l);
  if (sat === 0) {
    const v = clamp255(light * 255);
    return { r: v, g: v, b: v };
  }
  const q = light < 0.5 ? light * (1 + sat) : light + sat - light * sat;
  const p = 2 * light - q;
  const channel = (offset: number) => {
    let t = hue + offset;
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return {
    r: clamp255(channel(1 / 3) * 255),
    g: clamp255(channel(0) * 255),
    b: clamp255(channel(-1 / 3) * 255),
  };
}

export function colourDynamics(
  foreground: Rgb,
  background: Rgb,
  input: {
    fgBgJitter?: number;
    hueJitter?: number;
    saturationJitter?: number;
    brightnessJitter?: number;
    purityJitter?: number;
  },
  rng: () => number,
): Rgb {
  const mix = clamp01(input.fgBgJitter ?? 0) * rng();
  const base: Rgb = {
    r: foreground.r + (background.r - foreground.r) * mix,
    g: foreground.g + (background.g - foreground.g) * mix,
    b: foreground.b + (background.b - foreground.b) * mix,
  };
  const hsl = rgbToHsl(base);
  const hue = hsl.h + (rng() * 2 - 1) * 180 * clamp01(input.hueJitter ?? 0);
  const sat =
    hsl.s *
    (1 + (rng() * 2 - 1) * clamp01(input.saturationJitter ?? 0)) *
    (1 + (rng() * 2 - 1) * clamp01(input.purityJitter ?? 0));
  const light = hsl.l * (1 + (rng() * 2 - 1) * clamp01(input.brightnessJitter ?? 0));
  return hslToRgb(hue, sat, light);
}

export function transferAlpha(
  input: {
    opacity: number;
    flow: number;
    opacityJitter?: number;
    flowJitter?: number;
    control?: number;
  },
  rng: () => number,
): { opacity: number; flow: number; dabAlpha: number } {
  const control = clamp01(input.control ?? 1);
  const opacity =
    clamp01(input.opacity) * (1 - clamp01(input.opacityJitter ?? 0) * control * rng());
  const flow = clamp01(input.flow) * (1 - clamp01(input.flowJitter ?? 0) * control * rng());
  return { opacity, flow, dabAlpha: Math.min(opacity, flow) };
}

/** Airbrush build-up: repeated dabs accumulate toward the opacity cap. */
export function buildUpAlpha(dabAlpha: number, passes: number, opacityCap: number): number {
  const accumulated = 1 - (1 - clamp01(dabAlpha)) ** Math.max(0, passes);
  return Math.min(clamp01(opacityCap), accumulated);
}

/** Pulled-string smoothing: anchor follows only past the radius. */
export function pulledString(
  points: BrushPoint[],
  radius: number,
  input: { catchUp?: boolean; zoom?: number } = {},
): BrushPoint[] {
  if (!points.length) return [];
  const effective = Math.max(0, radius / Math.max(0.01, input.zoom ?? 1));
  let anchor = { ...points[0]! };
  const out: BrushPoint[] = [{ ...anchor }];
  for (const point of points.slice(1)) {
    const dx = point.x - anchor.x;
    const dy = point.y - anchor.y;
    const distance = Math.hypot(dx, dy);
    if (distance > effective && distance > 0) {
      anchor = {
        x: point.x - (dx / distance) * effective,
        y: point.y - (dy / distance) * effective,
      };
    }
    out.push({ ...anchor });
  }
  if (input.catchUp) out.push({ ...points[points.length - 1]! });
  return out;
}

export type SymmetryMode =
  | 'vertical'
  | 'horizontal'
  | 'dual-axis'
  | 'diagonal'
  | 'parallel'
  | 'radial'
  | 'circle'
  | 'mandala'
  | 'spiral'
  | 'wavy';

export function symmetryTransforms(
  point: BrushPoint,
  canvas: { width: number; height: number },
  mode: SymmetryMode,
  input: { segments?: number; spacing?: number } = {},
): BrushPoint[] {
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const segments = Math.max(2, Math.round(input.segments ?? 6));
  const rotate = (p: BrushPoint, angleDeg: number, scale = 1): BrushPoint => {
    const angle = (angleDeg * Math.PI) / 180;
    const dx = (p.x - cx) * scale;
    const dy = (p.y - cy) * scale;
    return {
      x: cx + dx * Math.cos(angle) - dy * Math.sin(angle),
      y: cy + dx * Math.sin(angle) + dy * Math.cos(angle),
    };
  };
  switch (mode) {
    case 'vertical':
      return [{ ...point }, { x: canvas.width - point.x, y: point.y }];
    case 'horizontal':
      return [{ ...point }, { x: point.x, y: canvas.height - point.y }];
    case 'dual-axis':
      return [
        { ...point },
        { x: canvas.width - point.x, y: point.y },
        { x: point.x, y: canvas.height - point.y },
        { x: canvas.width - point.x, y: canvas.height - point.y },
      ];
    case 'diagonal':
      return [{ ...point }, { x: cx + (point.y - cy), y: cy + (point.x - cx) }];
    case 'parallel': {
      const spacing = input.spacing ?? 40;
      return Array.from({ length: segments }, (_, i) => ({
        x: point.x + (i - (segments - 1) / 2) * spacing,
        y: point.y,
      }));
    }
    case 'radial':
    case 'circle':
      return Array.from({ length: segments }, (_, i) => rotate(point, (360 / segments) * i));
    case 'mandala': {
      const mirrored = { x: canvas.width - point.x, y: point.y };
      return Array.from({ length: segments }, (_, i) => [
        rotate(point, (360 / segments) * i),
        rotate(mirrored, (360 / segments) * i),
      ]).flat();
    }
    case 'spiral':
      return Array.from({ length: segments }, (_, i) =>
        rotate(point, (360 / segments) * i, 1 - i / (segments * 2)),
      );
    case 'wavy':
      return [
        { ...point },
        { x: canvas.width - point.x, y: point.y + Math.sin(point.x / 20) * 10 },
      ];
  }
}

export interface MixerState {
  load: number;
  colour: Rgb;
}

/** One mixer dab: deposit by flow×load, pick up canvas by wet×mix. */
export function mixerStep(
  state: MixerState,
  canvasColour: Rgb,
  input: { wet: number; mix: number; flow: number },
): { state: MixerState; depositAlpha: number } {
  const wet = clamp01(input.wet);
  const flow = clamp01(input.flow);
  const pickup = wet * clamp01(input.mix) * flow;
  const colour: Rgb = {
    r: clamp255(state.colour.r + (canvasColour.r - state.colour.r) * pickup),
    g: clamp255(state.colour.g + (canvasColour.g - state.colour.g) * pickup),
    b: clamp255(state.colour.b + (canvasColour.b - state.colour.b) * pickup),
  };
  const consumed = flow * (1 - wet * 0.5) * 0.2;
  return {
    state: { load: clamp01(state.load - consumed), colour },
    depositAlpha: flow * clamp01(state.load),
  };
}

export function eraserAlpha(currentAlpha: number, tip: number, opacity: number): number {
  return clamp01(currentAlpha) * (1 - clamp01(tip) * clamp01(opacity));
}

export function blockEraserContains(point: BrushPoint, centre: BrushPoint, size: number): boolean {
  return Math.abs(point.x - centre.x) <= size / 2 && Math.abs(point.y - centre.y) <= size / 2;
}

export function toleranceMatch(a: Rgb, b: Rgb, tolerance: number): boolean {
  return (
    Math.abs(a.r - b.r) <= tolerance &&
    Math.abs(a.g - b.g) <= tolerance &&
    Math.abs(a.b - b.b) <= tolerance
  );
}

/** Bucket / magic-eraser coverage over a grayscale grid (0–255). */
export function floodCoverage(
  grid: number[][],
  start: { x: number; y: number },
  tolerance: number,
  contiguous: boolean,
): number {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const seed = grid[start.y]?.[start.x];
  if (seed === undefined) return 0;
  const matches = (x: number, y: number) => Math.abs((grid[y]?.[x] ?? -999) - seed) <= tolerance;
  if (!contiguous) {
    let count = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (matches(x, y)) count++;
    return count;
  }
  const seen = new Set<string>([`${start.x},${start.y}`]);
  const queue = [start];
  while (queue.length) {
    const current = queue.pop()!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const x = current.x + dx;
      const y = current.y + dy;
      const key = `${x},${y}`;
      if (x < 0 || y < 0 || x >= width || y >= height || seen.has(key) || !matches(x, y)) continue;
      seen.add(key);
      queue.push({ x, y });
    }
  }
  return seen.size;
}

export type GradientType = 'linear' | 'radial' | 'angle' | 'reflected' | 'diamond';

export function gradientT(
  type: GradientType,
  point: BrushPoint,
  from: BrushPoint,
  to: BrushPoint,
): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.max(0.01, Math.hypot(dx, dy));
  const linear = clamp01(((point.x - from.x) * dx + (point.y - from.y) * dy) / (length * length));
  switch (type) {
    case 'linear':
      return linear;
    case 'radial':
      return clamp01(Math.hypot(point.x - from.x, point.y - from.y) / length);
    case 'angle': {
      const base = Math.atan2(dy, dx);
      const angle = Math.atan2(point.y - from.y, point.x - from.x);
      return (
        clamp01((((angle - base) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI)
      );
    }
    case 'reflected':
      return Math.abs(2 * linear - 1);
    case 'diamond':
      return clamp01((Math.abs(point.x - from.x) + Math.abs(point.y - from.y)) / length);
  }
}

export interface GradientStop {
  pos: number;
  colour: Rgb;
  opacity?: number;
  midpoint?: number;
}

export function gradientColour(
  stops: GradientStop[],
  t: number,
  input: { reverse?: boolean } = {},
): { colour: Rgb; opacity: number } {
  const sorted = [...stops].sort((a, b) => a.pos - b.pos);
  const at = clamp01(input.reverse ? 1 - t : t);
  const first = sorted[0]!;
  const last = sorted[sorted.length - 1]!;
  if (at <= first.pos) return { colour: first.colour, opacity: first.opacity ?? 1 };
  if (at >= last.pos) return { colour: last.colour, opacity: last.opacity ?? 1 };
  for (let i = 1; i < sorted.length; i++) {
    const left = sorted[i - 1]!;
    const right = sorted[i]!;
    if (at > right.pos) continue;
    const span = Math.max(0.0001, right.pos - left.pos);
    let u = (at - left.pos) / span;
    const midpoint = Math.max(0.01, Math.min(0.99, right.midpoint ?? 0.5));
    u = u < midpoint ? (0.5 * u) / midpoint : 0.5 + (0.5 * (u - midpoint)) / (1 - midpoint);
    return {
      colour: {
        r: clamp255(left.colour.r + (right.colour.r - left.colour.r) * u),
        g: clamp255(left.colour.g + (right.colour.g - left.colour.g) * u),
        b: clamp255(left.colour.b + (right.colour.b - left.colour.b) * u),
      },
      opacity: (left.opacity ?? 1) + ((right.opacity ?? 1) - (left.opacity ?? 1)) * u,
    };
  }
  return { colour: last.colour, opacity: last.opacity ?? 1 };
}

/** Pattern tile coordinate with scale/angle, wrapped into the tile. */
export function patternCoord(
  point: BrushPoint,
  input: { tileWidth: number; tileHeight: number; scale?: number; angleDeg?: number },
): BrushPoint {
  const scale = Math.max(0.01, input.scale ?? 1);
  const angle = (-(input.angleDeg ?? 0) * Math.PI) / 180;
  const rotatedX = (point.x * Math.cos(angle) - point.y * Math.sin(angle)) / scale;
  const rotatedY = (point.x * Math.sin(angle) + point.y * Math.cos(angle)) / scale;
  const wrap = (value: number, size: number) => ((value % size) + size) % size;
  return { x: wrap(rotatedX, input.tileWidth), y: wrap(rotatedY, input.tileHeight) };
}
