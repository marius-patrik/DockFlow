import type { LadderFallback } from './video-performance';

/**
 * Honest quality ladder: a source keeps its native rung only when the
 * measured encode speed is realtime (factor ≥ 1×). Below that the cap
 * steps down so playback never stalls waiting for the encoder; the
 * reason is stated for the job UI instead of silently degrading.
 */
export function ladderFallback(input: {
  sourceHeight: number;
  codec: string;
  realtimeFactor: number;
}): LadderFallback {
  const factor = Number.isFinite(input.realtimeFactor) ? input.realtimeFactor : 0;
  if (factor >= 1) {
    return {
      maxHeight: null,
      realtime: true,
      reason: `${input.codec} ${input.sourceHeight}p encodes at ${factor.toFixed(2)}× realtime; native rung kept.`,
    };
  }
  const cap = factor >= 0.6 ? 1080 : factor >= 0.35 ? 720 : 480;
  const maxHeight = Math.min(cap, input.sourceHeight);
  return {
    maxHeight,
    realtime: false,
    reason: `${input.codec} ${input.sourceHeight}p encodes at ${factor.toFixed(2)}× realtime on this host; ladder capped at ${maxHeight}p so playback stays ahead of the encoder.`,
  };
}
