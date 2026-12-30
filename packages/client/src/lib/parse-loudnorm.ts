import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { Loudness } from './video-more';

/** Parse the JSON block ffmpeg loudnorm prints to stderr. */
export function parseLoudnorm(stderr: string): Loudness | null {
  const start = stderr.lastIndexOf('{');
  const end = stderr.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const raw = JSON.parse(stderr.slice(start, end + 1)) as Record<string, string>;
    const num = (key: string) => Number(raw[key]);
    const integratedLufs = num('input_i');
    if (!Number.isFinite(integratedLufs)) return null;
    return {
      integratedLufs,
      truePeakDbtp: num('input_tp'),
      loudnessRangeLu: num('input_lra'),
      thresholdLufs: num('input_thresh'),
    };
  } catch (error) {
    ignoreCaughtError(
      'parse loudnorm output',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}
