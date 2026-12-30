/**
 * Waveform overview peaks: max-absolute per bucket from interleaved or
 * mono PCM samples (float -1..1 or int16 when `int16`), normalised so
 * the loudest bucket is 1 (silence stays 0).
 */
export function waveformPeaks(samples: ArrayLike<number>, buckets = 240, int16 = false): number[] {
  const count = Math.max(1, Math.min(2000, Math.floor(buckets)));
  const out = new Array<number>(count).fill(0);
  if (!samples.length) return out;
  const perBucket = samples.length / count;
  let loudest = 0;
  for (let bucket = 0; bucket < count; bucket++) {
    const start = Math.floor(bucket * perBucket);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor((bucket + 1) * perBucket)));
    let peak = 0;
    for (let i = start; i < end; i++) {
      const value = Math.abs(samples[i] ?? 0) / (int16 ? 32768 : 1);
      if (value > peak) peak = value;
    }
    out[bucket] = peak;
    if (peak > loudest) loudest = peak;
  }
  if (loudest > 0)
    for (let i = 0; i < count; i++) out[i] = Math.round(((out[i] ?? 0) / loudest) * 1000) / 1000;
  return out;
}
