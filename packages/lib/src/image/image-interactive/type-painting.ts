/**
 * Image slice 27 (§42): variable/colour font rules, mixer-brush
 * reservoir model, content-aware sampling mask + adaptation, brush
 * HUD drag geometry. Pure; shared by panel, probes and unit tests.
 */
import type { Rgb } from '@dockflow/lib/image/image-detail';

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));
const clamp01 = (value: number) => clamp(value, 0, 1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpRgb = (a: Rgb, b: Rgb, t: number): Rgb => ({
  r: Math.round(lerp(a.r, b.r, t)),
  g: Math.round(lerp(a.g, b.g, t)),
  b: Math.round(lerp(a.b, b.b, t)),
});

// --- Variable fonts -------------------------------------------------

export interface VariableAxis {
  tag: string;
  name: string;
  min: number;
  default: number;
  max: number;
}

export const REGISTERED_AXES: VariableAxis[] = [
  { tag: 'wght', name: 'Weight', min: 100, default: 400, max: 900 },
  { tag: 'wdth', name: 'Width', min: 50, default: 100, max: 200 },
  { tag: 'slnt', name: 'Slant', min: -12, default: 0, max: 0 },
  { tag: 'ital', name: 'Italic', min: 0, default: 0, max: 1 },
  { tag: 'opsz', name: 'Optical size', min: 8, default: 14, max: 144 },
];

/** Clamp axis values to each axis range; unknown tags are dropped,
 * missing axes take their default. */
export function clampAxisValues(
  axes: VariableAxis[],
  values: Record<string, number>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const axis of axes) {
    const raw = values[axis.tag];
    out[axis.tag] = clamp(raw ?? axis.default, axis.min, axis.max);
  }
  return out;
}

/** `font-variation-settings` value, tags sorted for determinism. */
export function variationSettings(values: Record<string, number>): string {
  return Object.keys(values)
    .sort()
    .map((tag) => `"${tag}" ${Math.round((values[tag] ?? 0) * 100) / 100}`)
    .join(', ');
}

/** Interpolate between two named instances (t clamped 0..1). */
export function interpolateInstance(
  axes: VariableAxis[],
  from: Record<string, number>,
  to: Record<string, number>,
  t: number,
): Record<string, number> {
  const a = clampAxisValues(axes, from);
  const b = clampAxisValues(axes, to);
  const out: Record<string, number> = {};
  for (const axis of axes) out[axis.tag] = lerp(a[axis.tag] ?? 0, b[axis.tag] ?? 0, clamp01(t));
  return out;
}

/** Eased preview keyframes animating axis values from → to. */
export function axisKeyframes(
  axes: VariableAxis[],
  from: Record<string, number>,
  to: Record<string, number>,
  steps: number,
): Record<string, number>[] {
  const count = Math.max(2, Math.min(120, Math.round(steps) || 2));
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
    return interpolateInstance(axes, from, to, eased);
  });
}

// --- Colour fonts ---------------------------------------------------

export interface ColourGlyphLayer {
  glyphId: number;
  /** CPAL palette index; 0xffff = foreground colour. */
  paletteIndex: number;
}

export interface ResolvedGlyphLayer {
  glyphId: number;
  colour: Rgb;
  usesForeground: boolean;
}

export function resolveColourGlyph(
  layers: ColourGlyphLayer[],
  palette: Rgb[],
  foreground: Rgb,
): ResolvedGlyphLayer[] {
  return layers.map((layer) => {
    const usesForeground = layer.paletteIndex === 0xffff || !palette[layer.paletteIndex];
    return {
      glyphId: layer.glyphId,
      colour: usesForeground ? foreground : palette[layer.paletteIndex]!,
      usesForeground,
    };
  });
}

// --- Mixer brush ----------------------------------------------------

export interface MixerReservoir {
  colour: Rgb;
  /** Paint amount on the brush, 0..1. */
  load: number;
}

export interface MixerParams {
  /** How much canvas paint the brush picks up, 0..1. */
  wet: number;
  /** Reservoir vs canvas ratio in deposited paint, 0..1. */
  mix: number;
  /** Deposition rate, 0..1. */
  flow: number;
}

export const cleanBrush = (): MixerReservoir => ({ colour: { r: 0, g: 0, b: 0 }, load: 0 });

export const loadBrush = (colour: Rgb, load: number): MixerReservoir => ({
  colour,
  load: clamp01(load),
});

/**
 * One mixer-brush dab over a canvas colour (sample-all-layers).
 * Deposited colour mixes canvas toward reservoir by mix·flow·load;
 * the reservoir picks canvas colour up by wet and depletes by flow,
 * slower when wet (wet paint replenishes from the canvas).
 */
export function mixerStep(
  reservoir: MixerReservoir,
  canvas: Rgb,
  params: MixerParams,
): { deposited: Rgb; reservoir: MixerReservoir } {
  const wet = clamp01(params.wet);
  const mix = clamp01(params.mix);
  const flow = clamp01(params.flow);
  const deposited = lerpRgb(canvas, reservoir.colour, mix * flow * reservoir.load);
  const pickedUp = lerpRgb(reservoir.colour, canvas, wet * (1 - mix) * 0.5);
  const load = clamp01(reservoir.load - flow * (1 - wet) * 0.02 + wet * flow * 0.005);
  return { deposited, reservoir: { colour: pickedUp, load } };
}

export function mixerStrokeSimulate(
  reservoir: MixerReservoir,
  canvasColours: Rgb[],
  params: MixerParams,
): { deposited: Rgb[]; reservoir: MixerReservoir } {
  let current = reservoir;
  const deposited: Rgb[] = [];
  for (const canvas of canvasColours) {
    const step = mixerStep(current, canvas, params);
    deposited.push(step.deposited);
    current = step.reservoir;
  }
  return { deposited, reservoir: current };
}

// --- Content-aware sampling -----------------------------------------

export interface SamplingStroke {
  x: number;
  y: number;
  radius: number;
  mode: 'include' | 'exclude';
}

/**
 * Sampling weight at a point. With include strokes present the base
 * is 0 (only painted areas sample); otherwise base is 1. Exclude
 * strokes always subtract. Soft falloff to the stroke edge.
 */
export function samplingWeightAt(strokes: SamplingStroke[], x: number, y: number): number {
  let weight = strokes.some((stroke) => stroke.mode === 'include') ? 0 : 1;
  for (const stroke of strokes) {
    const distance = Math.hypot(x - stroke.x, y - stroke.y);
    const radius = Math.max(1, stroke.radius);
    if (distance >= radius) continue;
    const falloff = 1 - distance / radius;
    weight += stroke.mode === 'include' ? falloff : -falloff;
  }
  return clamp01(weight);
}

export function samplingMaskGrid(
  strokes: SamplingStroke[],
  width: number,
  height: number,
): number[] {
  const w = Math.max(1, Math.min(512, Math.round(width)));
  const h = Math.max(1, Math.min(512, Math.round(height)));
  return Array.from({ length: w * h }, (_, i) =>
    samplingWeightAt(strokes, i % w, Math.floor(i / w)),
  );
}

export interface Adaptation {
  rotationDeg: number;
  scale: number;
  mirror: boolean;
}

/** Fill-source adaptation matrix [a,b,c,d] (rotation · scale · mirror). */
export function adaptationMatrix(adaptation: Adaptation): [number, number, number, number] {
  const radians = (clamp(adaptation.rotationDeg, -180, 180) * Math.PI) / 180;
  const scale = clamp(adaptation.scale, 0.1, 10);
  const mirror = adaptation.mirror ? -1 : 1;
  const cos = Math.cos(radians) * scale;
  const sin = Math.sin(radians) * scale;
  return [cos * mirror, sin * mirror, -sin, cos];
}

export function applyAdaptation(
  point: { x: number; y: number },
  adaptation: Adaptation,
): { x: number; y: number } {
  const [a, b, c, d] = adaptationMatrix(adaptation);
  return { x: a * point.x + c * point.y, y: b * point.x + d * point.y };
}

// --- Brush HUD drag ---------------------------------------------------

/** HUD drag: horizontal delta resizes, vertical delta sets hardness. */
export function brushHudDrag(
  start: { size: number; hardness: number },
  delta: { x: number; y: number },
): { size: number; hardness: number } {
  return {
    size: clamp(Math.round(start.size + delta.x), 1, 5000),
    hardness: clamp01(start.hardness - delta.y / 200),
  };
}
