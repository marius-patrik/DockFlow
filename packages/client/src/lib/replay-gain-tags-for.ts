import { REPLAYGAIN_REFERENCE_LUFS } from './video-audio';

/** Tags for a measured loudness (EBU R128 scan result). */
export function replayGainTagsFor(
  integratedLufs: number,
  truePeakDbtp: number,
): Record<string, string> {
  const gainDb = REPLAYGAIN_REFERENCE_LUFS - integratedLufs;
  const peak = 10 ** (truePeakDbtp / 20);
  return {
    REPLAYGAIN_TRACK_GAIN: `${gainDb >= 0 ? '+' : ''}${gainDb.toFixed(2)} dB`,
    REPLAYGAIN_TRACK_PEAK: peak.toFixed(6),
    REPLAYGAIN_REFERENCE_LOUDNESS: '89.0 dB',
  };
}
