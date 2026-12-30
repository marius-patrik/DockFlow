import type { ExternalAudioPlan } from './video-audio-codecs';

/**
 * External audio (dub/commentary) delay plan (§4): delay clamps to
 * ±60 s (the §9 A/V-sync bound); positive delays the external track
 * with adelay, negative trims its head with atrim+asetpts.
 */
export function externalAudioPlan(input: {
  delayMs?: number | null | undefined;
}): ExternalAudioPlan {
  const requested = Math.round(input.delayMs ?? 0);
  const delayMs = Math.min(60_000, Math.max(-60_000, requested));
  const filter =
    delayMs > 0
      ? `adelay=${delayMs}:all=1`
      : delayMs < 0
        ? `atrim=start=${(-delayMs / 1000).toFixed(3)},asetpts=PTS-STARTPTS`
        : null;
  return {
    delayMs,
    clamped: delayMs !== requested,
    filter,
    note:
      delayMs === 0
        ? 'External audio plays in sync as muxed.'
        : delayMs > 0
          ? `External audio delayed ${delayMs} ms to line up with the picture.`
          : `External audio advanced ${-delayMs} ms (head trimmed) to line up with the picture.`,
  };
}
