/** Image analysis + measurement pure logic (Photoshop parity §18/§19).
 * Geometry, scale calibration, count groups, stack-statistic moments and
 * measurement-log formatting. No pixel access: the server feeds values in,
 * so every function here is unit-testable and shared by panel readouts. */
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';

export interface AnalysisPoint {
  x: number;
  y: number;
}

/** Measurement scale: `pixels` image pixels equal `logicalLength` `unit`s.
 * Photoshop's Set Measurement Scale (custom presets + resolution default). */
export interface MeasurementScale {
  pixels: number;
  logicalLength: number;
  unit: string;
}

export interface ColorSampler {
  id: string;
  x: number;
  y: number;
  /** Sample size edge in px (1 = point sample, Photoshop 3x3/5x5/...). */
  size: number;
}

export interface CountMark {
  x: number;
  y: number;
}

export interface CountGroup {
  id: string;
  name: string;
  color: { r: number; g: number; b: number };
  marks: CountMark[];
}

export type MeasurementKind = 'distance' | 'angle' | 'area' | 'count' | 'selection' | 'ruler';

export interface MeasurementEntry {
  id: string;
  kind: MeasurementKind;
  label: string;
  /** Value in image pixels (or px^2 for area, degrees for angle, count). */
  pixels: number;
  /** Value converted through the measurement scale at record time. */
  logical: number;
  unit: string;
  recordedAt: string;
  detail?: string;
}

export interface HistoryOptions {
  /** Cap on retained undo states (Photoshop 1-1000; we clamp to 200 states
   * because each state is a full document record). */
  states: number;
  autoFirstSnapshot: boolean;
  snapshotOnSave: boolean;
  nonLinear: boolean;
  visibilityUndoable: boolean;
}

export const DEFAULT_HISTORY_OPTIONS: HistoryOptions = {
  states: 30,
  autoFirstSnapshot: true,
  snapshotOnSave: false,
  nonLinear: false,
  visibilityUndoable: true,
};

export function clampHistoryOptions(options: PartialUndefined<HistoryOptions>): HistoryOptions {
  return {
    states: Math.max(
      1,
      Math.min(200, Math.round(options.states ?? DEFAULT_HISTORY_OPTIONS.states)),
    ),
    autoFirstSnapshot: options.autoFirstSnapshot ?? DEFAULT_HISTORY_OPTIONS.autoFirstSnapshot,
    snapshotOnSave: options.snapshotOnSave ?? DEFAULT_HISTORY_OPTIONS.snapshotOnSave,
    nonLinear: options.nonLinear ?? DEFAULT_HISTORY_OPTIONS.nonLinear,
    visibilityUndoable: options.visibilityUndoable ?? DEFAULT_HISTORY_OPTIONS.visibilityUndoable,
  };
}

/** Logical units per pixel for a scale; resolution default = 1 unit per
 * `resolution` px (inches at document resolution, Photoshop default). */
export function unitsPerPixel(scale: MeasurementScale | null | undefined, resolution = 72): number {
  if (scale && scale.pixels > 0 && scale.logicalLength > 0)
    return scale.logicalLength / scale.pixels;
  return 1 / Math.max(1, resolution);
}

export function scaleUnit(scale: MeasurementScale | null | undefined): string {
  return scale?.unit?.trim() ? scale.unit.trim() : 'in';
}

export function distancePx(a: AnalysisPoint, b: AnalysisPoint): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Angle at `vertex` between rays to `a` and `b`, degrees 0-180. */
export function angleDegrees(vertex: AnalysisPoint, a: AnalysisPoint, b: AnalysisPoint): number {
  const v1 = { x: a.x - vertex.x, y: a.y - vertex.y };
  const v2 = { x: b.x - vertex.x, y: b.y - vertex.y };
  const d1 = Math.hypot(v1.x, v1.y);
  const d2 = Math.hypot(v2.x, v2.y);
  if (!d1 || !d2) return 0;
  const cos = Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / (d1 * d2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Shoelace polygon area in px^2 (absolute). */
export function polygonAreaPx(points: AnalysisPoint[]): number {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    const q = points[(i + 1) % points.length]!;
    sum += p.x * q.y - q.x * p.y;
  }
  return Math.abs(sum / 2);
}

export function polygonPerimeterPx(points: AnalysisPoint[], closed = true): number {
  let sum = 0;
  const n = closed ? points.length : points.length - 1;
  for (let i = 0; i < n; i++) sum += distancePx(points[i]!, points[(i + 1) % points.length]!);
  return sum;
}

/** Convert a pixel measurement through the scale. Area squares the factor. */
export function toLogical(
  pixels: number,
  kind: MeasurementKind,
  scale: MeasurementScale | null | undefined,
  resolution = 72,
): { logical: number; unit: string } {
  if (kind === 'angle') return { logical: pixels, unit: 'deg' };
  if (kind === 'count') return { logical: pixels, unit: 'count' };
  const upp = unitsPerPixel(scale, resolution);
  const unit = scaleUnit(scale);
  if (kind === 'area') return { logical: pixels * upp * upp, unit: `${unit}^2` };
  return { logical: pixels * upp, unit };
}

export interface StackMoments {
  mean: number;
  median: number;
  minimum: number;
  maximum: number;
  range: number;
  sum: number;
  variance: number;
  stddev: number;
  skewness: number;
  kurtosis: number;
  entropy: number;
}

/** Per-pixel stack statistics over one channel's layer values (Photoshop
 * Stack Mode set). Kurtosis is excess kurtosis; entropy is Shannon entropy
 * of the value distribution in bits. */
export function stackMoments(values: number[]): StackMoments {
  const n = values.length || 1;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  let m2 = 0;
  let m3 = 0;
  let m4 = 0;
  const counts = new Map<number, number>();
  for (const v of values) {
    const d = v - mean;
    m2 += d * d;
    m3 += d * d * d;
    m4 += d * d * d * d;
    counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  m2 /= n;
  m3 /= n;
  m4 /= n;
  const stddev = Math.sqrt(m2);
  let entropy = 0;
  for (const c of counts.values()) {
    const p = c / n;
    entropy -= p * Math.log2(p);
  }
  return {
    mean,
    median: sorted[Math.floor(sorted.length / 2)] ?? 0,
    minimum: sorted[0] ?? 0,
    maximum: sorted[sorted.length - 1] ?? 0,
    range: (sorted[sorted.length - 1] ?? 0) - (sorted[0] ?? 0),
    sum,
    variance: m2,
    stddev,
    skewness: stddev > 0 ? m3 / stddev ** 3 : 0,
    kurtosis: m2 > 0 ? m4 / (m2 * m2) - 3 : 0,
    entropy,
  };
}

export type StackMode =
  | 'mean'
  | 'median'
  | 'minimum'
  | 'maximum'
  | 'range'
  | 'sum'
  | 'variance'
  | 'stddev'
  | 'skewness'
  | 'kurtosis'
  | 'entropy';

/** Display mapping for a stack mode value into 0-255 (Photoshop scales the
 * float result; signed modes centre on 128). */
export function stackModeValue(moments: StackMoments, mode: StackMode): number {
  switch (mode) {
    case 'mean':
      return moments.mean;
    case 'median':
      return moments.median;
    case 'minimum':
      return moments.minimum;
    case 'maximum':
      return moments.maximum;
    case 'range':
      return moments.range;
    case 'sum':
      return moments.sum;
    case 'variance':
      return moments.variance / 255;
    case 'stddev':
      return moments.stddev * 2;
    case 'skewness':
      return 128 + moments.skewness * 64;
    case 'kurtosis':
      return 128 + moments.kurtosis * 32;
    case 'entropy':
      return moments.entropy * 64;
  }
}

/** Measurement log as CSV (Photoshop Export Measurements). */
export function measurementLogCsv(entries: MeasurementEntry[]): string {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = entries.map((e) =>
    [
      e.recordedAt,
      e.kind,
      esc(e.label),
      e.pixels.toFixed(3),
      e.logical.toFixed(4),
      esc(e.unit),
      esc(e.detail ?? ''),
    ].join(','),
  );
  return ['recorded_at,kind,label,pixels,logical,unit,detail', ...rows].join('\n');
}

/** Count-group summary rows for export/readout. */
export function countGroupSummary(groups: CountGroup[]): { name: string; count: number }[] {
  return groups.map((g) => ({ name: g.name, count: g.marks.length }));
}
