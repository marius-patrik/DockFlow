import type { SpeechPlaybackPlan } from '@dockflow/lib/music-podcast-depth';

/** Speech parameters the player applies in its WebAudio graph. */
export function speechPlaybackPlan(options: {
  speed?: number | undefined;
  silenceTrim?: boolean | undefined;
  voiceBoost?: boolean | undefined;
}): SpeechPlaybackPlan {
  const speed = Math.min(3, Math.max(0.5, options.speed ?? 1));
  return {
    speed,
    silenceTrim: {
      enabled: options.silenceTrim === true,
      thresholdDb: -45,
      maxSilenceSec: 0.4,
    },
    voiceBoost: {
      enabled: options.voiceBoost === true,
      compressor: { thresholdDb: -24, ratio: 4, attackMs: 5, releaseMs: 180 },
      presenceEq: { frequencyHz: 3000, gainDb: 3 },
      makeupGainDb: 4,
    },
  };
}
