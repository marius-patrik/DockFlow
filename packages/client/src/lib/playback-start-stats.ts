import { MUSIC_PERFORMANCE_BUDGETS } from './music-performance';

export function playbackStartStats(samplesMs: number[]): {
  count: number;
  p50Ms: number | null;
  p95Ms: number | null;
  withinBudget: boolean;
} {
  const samples = samplesMs
    .filter((sample) => Number.isFinite(sample) && sample >= 0)
    .sort((a, b) => a - b);
  if (!samples.length) return { count: 0, p50Ms: null, p95Ms: null, withinBudget: false };
  const at = (quantile: number) =>
    samples[Math.min(samples.length - 1, Math.floor(quantile * samples.length))] as number;
  const p95Ms = at(0.95);
  return {
    count: samples.length,
    p50Ms: at(0.5),
    p95Ms,
    withinBudget: p95Ms <= MUSIC_PERFORMANCE_BUDGETS.playbackStartMs,
  };
}
