import type { SessionHealth, SessionSample } from './video-performance';

/** Long-session health from timed heap samples: least-squares slope,
 * 8 h projection, leak verdict above 25 MB/h sustained growth. */
export function sessionHealth(samples: SessionSample[]): SessionHealth {
  const clean = samples
    .filter((sample) => Number.isFinite(sample.atSec) && Number.isFinite(sample.heapMb))
    .sort((a, b) => a.atSec - b.atSec);
  if (clean.length < 3 || (clean[clean.length - 1]?.atSec ?? 0) - (clean[0]?.atSec ?? 0) < 60) {
    return { slopeMbPerHour: null, projected8hMb: null, verdict: 'insufficient-samples' };
  }
  const n = clean.length;
  const meanX = clean.reduce((sum, sample) => sum + sample.atSec, 0) / n;
  const meanY = clean.reduce((sum, sample) => sum + sample.heapMb, 0) / n;
  let numerator = 0;
  let denominator = 0;
  for (const sample of clean) {
    numerator += (sample.atSec - meanX) * (sample.heapMb - meanY);
    denominator += (sample.atSec - meanX) ** 2;
  }
  const slopeMbPerSec = denominator === 0 ? 0 : numerator / denominator;
  const slopeMbPerHour = slopeMbPerSec * 3600;
  const last = clean[clean.length - 1];
  const projected8hMb = (last?.heapMb ?? 0) + slopeMbPerHour * 8;
  return {
    slopeMbPerHour,
    projected8hMb,
    verdict: slopeMbPerHour > 25 ? 'growing' : 'stable',
  };
}
