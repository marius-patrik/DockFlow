import type { ReplayGainPlan } from './video-audio-codecs';

/**
 * ReplayGain application decision (§4, applied by the §10 chain):
 * track vs album gain, capped so gain+peak never exceeds 0 dBFS when
 * clipping prevention is on (EBU R128 loudness lives in §10/§12).
 */
export function replayGainPlan(input: {
  mode?: 'off' | 'track' | 'album' | undefined;
  trackGainDb?: number | null | undefined;
  albumGainDb?: number | null | undefined;
  trackPeak?: number | null | undefined;
  albumPeak?: number | null | undefined;
  preventClipping?: boolean | undefined;
}): ReplayGainPlan {
  const mode = input.mode ?? 'off';
  if (mode === 'off') {
    return {
      mode,
      appliedDb: 0,
      peakCapped: false,
      note: 'ReplayGain off: programme loudness as mastered (§10 loudness normalisation is separate).',
    };
  }
  const gain = mode === 'album' ? input.albumGainDb : input.trackGainDb;
  const peak = mode === 'album' ? input.albumPeak : input.trackPeak;
  if (gain == null) {
    return {
      mode,
      appliedDb: 0,
      peakCapped: false,
      note: `No ${mode} ReplayGain tag on this source; scan loudness (§12) to write one.`,
    };
  }
  let appliedDb = Math.round(gain * 100) / 100;
  let peakCapped = false;
  if (input.preventClipping !== false && peak != null && peak > 0) {
    const maxDb = Math.round(-20 * Math.log10(peak) * 100) / 100;
    if (appliedDb > maxDb) {
      appliedDb = maxDb;
      peakCapped = true;
    }
  }
  return {
    mode,
    appliedDb,
    peakCapped,
    note: `${mode === 'album' ? 'Album' : 'Track'} ReplayGain ${appliedDb > 0 ? '+' : ''}${appliedDb} dB applied${peakCapped ? ', capped at the peak so nothing clips' : ''}.`,
  };
}
