import type { TuningSettings } from './diff-pair-types';
import { dist } from './dist';
import { pathLength } from './path-length';
import type { Point } from './routing-types';
import { samePoint } from './same-point';

/**
 * Meander points that add `extraMm` of length inside a straight run:
 * serpentine folds perpendicular to the run; sawtooth zig-zags at 45°.
 * Returns points from `start` to `end` and the achieved added length.
 */
export function meanderPath(
  start: Point,
  end: Point,
  extraMm: number,
  settings: Omit<TuningSettings, 'targetLengthMm'>,
): { points: Point[]; addedMm: number } {
  const run = dist(start, end);
  if (extraMm <= 0 || run === 0) return { points: [start, end], addedMm: 0 };
  const unit: Point = [(end[0] - start[0]) / run, (end[1] - start[1]) / run];
  const normal: Point = [-unit[1], unit[0]];
  const amplitude = Math.max(0.1, settings.amplitudeMm);
  const spacing = Math.max(0.1, settings.spacingMm);
  // Each fold adds ≈ 2·amplitude (serpentine) or 2·(√2−1)·amplitude (sawtooth
  // replaces a straight pitch with two diagonals).
  const perFold =
    settings.style === 'serpentine'
      ? 2 * amplitude
      : 2 * (Math.SQRT2 - 1) * amplitude + spacing * 0;
  const folds = Math.max(1, Math.ceil(extraMm / perFold));
  const pitch = spacing + (settings.style === 'serpentine' ? 0 : amplitude);
  const needed = folds * pitch;
  const scale = needed > run * 0.9 ? (run * 0.9) / needed : 1;
  const foldPitch = pitch * scale;
  const foldAmplitude = amplitude * (settings.style === 'serpentine' ? 1 : scale);
  const startOffset = (run - folds * foldPitch) / 2;
  const at = (along: number, side: number): Point => [
    start[0] + unit[0] * along + normal[0] * side,
    start[1] + unit[1] * along + normal[1] * side,
  ];
  const points: Point[] = [start, at(startOffset, 0)];
  for (let fold = 0; fold < folds; fold++) {
    const base = startOffset + fold * foldPitch;
    if (settings.style === 'serpentine') {
      const side = fold % 2 === 0 ? foldAmplitude : -foldAmplitude;
      points.push(at(base, side), at(base + foldPitch, side), at(base + foldPitch, 0));
    } else {
      points.push(at(base + foldPitch / 2, foldAmplitude), at(base + foldPitch, 0));
    }
  }
  points.push(end);
  const cleaned = points.filter((point, i) => i === 0 || !samePoint(point, points[i - 1] as Point));
  return { points: cleaned, addedMm: pathLength(cleaned) - run };
}
