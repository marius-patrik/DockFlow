import { latencyMedian } from './latency-median';

export interface FrameTraceStats {
  frames: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
  /** Frames per second implied by the median gap. */
  fps: number;
  /** Share of frames inside a 60 fps budget (gap ≤ 20 ms). */
  smoothShare: number;
}

/**
 * Summarise a frame-time trace (rAF gaps in ms) recorded across a
 * panel/tab/menu transition (UX §9: 60 fps on transitions, frame-time
 * trace in verify). Report-only numbers — no budget gate; an empty
 * trace yields NaN fields so an unobserved client fails loudly
 * instead of reading as perfectly smooth.
 */
export function frameTraceStats(gapsMs: readonly number[]): FrameTraceStats {
  const gaps = gapsMs.filter((gap) => Number.isFinite(gap) && gap > 0);
  if (gaps.length === 0) {
    return {
      frames: 0,
      medianMs: Number.NaN,
      p95Ms: Number.NaN,
      maxMs: Number.NaN,
      fps: Number.NaN,
      smoothShare: Number.NaN,
    };
  }
  const sorted = [...gaps].sort((a, b) => a - b);
  const medianMs = latencyMedian(gaps);
  return {
    frames: gaps.length,
    medianMs,
    p95Ms: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? Number.NaN,
    maxMs: sorted[sorted.length - 1] ?? Number.NaN,
    fps: medianMs > 0 ? 1000 / medianMs : Number.NaN,
    smoothShare: gaps.filter((gap) => gap <= 20).length / gaps.length,
  };
}
