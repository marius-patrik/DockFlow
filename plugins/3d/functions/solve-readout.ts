import { fitMotion } from './fit-motion';
import { markerAt } from './marker-at';
import type { BlenderTracking } from './scene-types';
import type { Point, SolveReadout } from './tracking';
import { clamp } from './tracking-clamp';

/** Solve readout: marker error stats + inter-keyframe motion fit
 * residual under each track's model, coverage and warnings. */
export function solveReadout(tracking: BlenderTracking): SolveReadout {
  const warnings: string[] = [];
  let markerCount = 0;
  let errSum = 0;
  let errMax = 0;
  const frames = new Set<number>();
  for (const track of tracking.tracks) {
    for (const m of track.markers) {
      markerCount++;
      errSum += m.error;
      errMax = Math.max(errMax, m.error);
      frames.add(m.frame);
    }
  }
  const { keyframeA, keyframeB } = tracking.solve;
  const src: Point[] = [];
  const dst: Point[] = [];
  for (const track of tracking.tracks) {
    const a = markerAt(track, keyframeA);
    const b = markerAt(track, keyframeB);
    if (a && b && track.markers.length > 1) {
      src.push(a);
      dst.push(b);
    }
  }
  const fit = src.length >= 2 ? fitMotion('affine', src, dst) : null;
  const meanError = markerCount ? errSum / markerCount : (fit?.meanError ?? 0);
  if (tracking.tracks.length < 8 && !tracking.solve.tripod)
    warnings.push('Fewer than 8 tracks: camera solve is under-constrained.');
  if (Math.abs(keyframeB - keyframeA) < 10)
    warnings.push('Solve keyframes are close together: weak parallax.');
  if (!tracking.clip.source) warnings.push('No movie clip opened.');
  const range = Math.max(1, tracking.clip.frameEnd - tracking.clip.frameStart + 1);
  return {
    trackCount: tracking.tracks.length,
    markerCount,
    meanError,
    maxError: Math.max(errMax, fit?.maxError ?? 0),
    coverage: clamp(frames.size / range, 0, 1),
    keyframeSpan: Math.abs(keyframeB - keyframeA),
    warnings,
  };
}
