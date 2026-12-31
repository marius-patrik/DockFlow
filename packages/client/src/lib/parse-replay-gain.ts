import type { ReplayGainTags } from './video-audio';

/** Parse REPLAYGAIN_* tags (any case, "−6.50 dB" / bare numbers). */
export function parseReplayGain(tags: Record<string, string>): ReplayGainTags {
  const lower = new Map(Object.entries(tags).map(([k, v]) => [k.toLowerCase(), v]));
  const gain = (key: string): number | null => {
    const raw = lower.get(key);
    if (!raw) return null;
    const parsed = Number.parseFloat(raw.replace(/db/i, '').trim());
    return Number.isFinite(parsed) ? parsed : null;
  };
  const peak = (key: string): number | null => {
    const raw = lower.get(key);
    if (!raw) return null;
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };
  return {
    trackGainDb: gain('replaygain_track_gain'),
    trackPeak: peak('replaygain_track_peak'),
    albumGainDb: gain('replaygain_album_gain'),
    albumPeak: peak('replaygain_album_peak'),
  };
}
