import type { PlaybackSample, PlaybackStatistics } from './video-metadata';

/** Statistics from player samples: frame counters are cumulative, so
 * totals are the last sample; bitrate graph is downsampled to at most
 * `graphPoints` buckets (bucket max, so spikes stay visible). */
export function playbackStatistics(
  samples: PlaybackSample[],
  graphPoints = 48,
): PlaybackStatistics {
  const sorted = [...samples].sort((a, b) => a.atSec - b.atSec);
  const last = sorted[sorted.length - 1];
  const decoded = last?.decodedFrames ?? 0;
  const dropped = last?.droppedFrames ?? 0;
  const bitrates = sorted.map((s) => s.bitrateBps).filter((b): b is number => b !== null && b > 0);
  const buffer = last?.bufferSec;
  const graph: Array<{ atSec: number; bitrateBps: number }> = [];
  const withBitrate = sorted.filter((s) => s.bitrateBps !== null && s.bitrateBps > 0);
  if (withBitrate.length > 0) {
    const bucketSize = Math.max(1, Math.ceil(withBitrate.length / graphPoints));
    for (let i = 0; i < withBitrate.length; i += bucketSize) {
      const bucket = withBitrate.slice(i, i + bucketSize);
      const first = bucket[0];
      if (!first) continue;
      graph.push({
        atSec: first.atSec,
        bitrateBps: Math.max(...bucket.map((s) => s.bitrateBps ?? 0)),
      });
    }
  }
  return {
    decodedFrames: decoded,
    droppedFrames: dropped,
    droppedPercent: decoded + dropped > 0 ? (dropped / (decoded + dropped)) * 100 : 0,
    averageBitrateBps:
      bitrates.length > 0
        ? Math.round(bitrates.reduce((a, b) => a + b, 0) / bitrates.length)
        : null,
    peakBitrateBps: bitrates.length > 0 ? Math.max(...bitrates) : null,
    bufferHealth:
      buffer === undefined
        ? 'unknown'
        : buffer >= 10
          ? 'healthy'
          : buffer >= 3
            ? 'low'
            : 'critical',
    bitrateGraph: graph,
  };
}
