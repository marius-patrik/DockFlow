export interface FpcalcResult {
  durationSec: number;
  fingerprint: string;
}

/**
 * Parse Chromaprint `fpcalc -json` output. Throws with the reason on
 * anything else, so a broken binary surfaces as a named error instead
 * of an empty identification.
 */
export function parseFpcalcOutput(stdout: string): FpcalcResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new Error('Chromaprint fpcalc returned unreadable output.');
  }
  const record = (parsed ?? {}) as Record<string, unknown>;
  const fingerprint = typeof record.fingerprint === 'string' ? record.fingerprint : '';
  const duration = typeof record.duration === 'number' ? record.duration : Number.NaN;
  if (!fingerprint || !Number.isFinite(duration) || duration <= 0) {
    throw new Error('Chromaprint fpcalc could not fingerprint this track.');
  }
  return { durationSec: Math.round(duration), fingerprint };
}
