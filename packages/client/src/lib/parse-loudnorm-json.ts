import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { LoudnessResult } from './music-analysis';
import { round2 } from './music-analysis-round2';

export function parseLoudnormJson(text: string): LoudnessResult | null {
  const match = text.match(/\{[^{}]*"input_i"[^{}]*\}/s);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]) as Record<string, string>;
    const integratedLufs = Number(parsed.input_i);
    const truePeakDb = Number(parsed.input_tp);
    if (!Number.isFinite(integratedLufs) || !Number.isFinite(truePeakDb)) return null;
    const gain = Math.min(-14 - integratedLufs, -1 - truePeakDb);
    return {
      integratedLufs: round2(integratedLufs),
      truePeakDb: round2(truePeakDb),
      loudnessRangeLu: round2(Number(parsed.input_lra) || 0),
      thresholdLufs: round2(Number(parsed.input_thresh) || 0),
      normalisationGainDb: round2(gain),
    };
  } catch (error) {
    ignoreCaughtError(
      'parse loudnorm json',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return null;
  }
}
