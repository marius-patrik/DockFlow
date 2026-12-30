import {
  LOUDNESS_TARGET_LUFS,
  type PlaybackDspPrefs,
  type ResolvedGain,
  type TrackLoudness,
} from './music-playback-engine';
import { clamp } from './music-playback-engine-clamp';

/**
 * Peak-safe normalisation gain. ReplayGain tags win for their mode;
 * analysed integrated loudness is the fallback (target −14 LUFS).
 * Gain never pushes the known peak past 1.0.
 */
export function resolvePlaybackGain(
  prefs: Pick<PlaybackDspPrefs, 'replayGainMode' | 'preampDb'>,
  track: TrackLoudness,
): ResolvedGain {
  const preamp = clamp(prefs.preampDb, -12, 12, 0);
  if (prefs.replayGainMode === 'off') {
    return { gainDb: preamp, gainLinear: 10 ** (preamp / 20), source: 'off', peakLimited: false };
  }
  let requested: number | null = null;
  let peak: number | null = null;
  let source: ResolvedGain['source'] = 'preamp-only';
  const tagGain =
    prefs.replayGainMode === 'album' ? track.replayGainAlbumGainDb : track.replayGainTrackGainDb;
  const tagPeak =
    prefs.replayGainMode === 'album' ? track.replayGainAlbumPeak : track.replayGainTrackPeak;
  if (typeof tagGain === 'number' && Number.isFinite(tagGain)) {
    requested = tagGain;
    peak = typeof tagPeak === 'number' && tagPeak > 0 ? tagPeak : null;
    source = prefs.replayGainMode === 'album' ? 'replaygain-album' : 'replaygain-track';
  } else if (typeof track.loudnessLufs === 'number' && Number.isFinite(track.loudnessLufs)) {
    requested = LOUDNESS_TARGET_LUFS - track.loudnessLufs;
    source = 'loudness';
  }
  let gainDb = clamp((requested ?? 0) + preamp, -24, 24, 0);
  let peakLimited = false;
  if (peak !== null) {
    const maxDb = -20 * Math.log10(peak);
    if (gainDb > maxDb) {
      gainDb = maxDb;
      peakLimited = true;
    }
  }
  return {
    gainDb: Math.round(gainDb * 100) / 100,
    gainLinear: 10 ** (gainDb / 20),
    source,
    peakLimited,
  };
}
