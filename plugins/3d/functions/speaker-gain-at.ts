import type { BlenderSpeaker } from './scene-types';

/** Speaker gain at a listener distance and angle from the speaker's
 * forward axis, following the Web Audio distance models Blender's
 * attenuation settings map onto, times the cone factor. */
export function speakerGainAt(speaker: BlenderSpeaker, distance: number, angle = 0): number {
  if (speaker.muted) return 0;
  const ref = speaker.distanceReference;
  const d = Math.max(distance, 0);
  let distanceGain: number;
  switch (speaker.distanceModel) {
    case 'linear': {
      const max = speaker.distanceMaximum > ref ? speaker.distanceMaximum : ref * 100;
      distanceGain = 1 - speaker.attenuation * ((Math.min(d, max) - ref) / (max - ref));
      break;
    }
    case 'exponential':
      distanceGain = (Math.max(d, ref) / ref) ** -speaker.attenuation;
      break;
    default:
      distanceGain = ref / (ref + speaker.attenuation * (Math.max(d, ref) - ref));
  }
  const inner = speaker.coneInnerAngle / 2;
  const outer = speaker.coneOuterAngle / 2;
  let coneGain = 1;
  if (angle > inner) {
    coneGain =
      angle >= outer
        ? speaker.coneOuterVolume
        : 1 + (speaker.coneOuterVolume - 1) * ((angle - inner) / Math.max(outer - inner, 1e-9));
  }
  return Math.max(0, speaker.volume * distanceGain * coneGain);
}
