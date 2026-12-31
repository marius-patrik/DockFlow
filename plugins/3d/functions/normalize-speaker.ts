import { clamp } from './scene-objects-clamp';
import type { BlenderSpeaker } from './scene-types';

export function normalizeSpeaker(speaker: BlenderSpeaker): BlenderSpeaker {
  const coneInnerAngle = clamp(speaker.coneInnerAngle, 0, Math.PI * 2, Math.PI);
  return {
    ...speaker,
    volume: clamp(speaker.volume, 0, 10, 1),
    pitch: clamp(speaker.pitch, 0.01, 10, 1),
    attenuation: clamp(speaker.attenuation, 0, 100, 1),
    distanceReference: clamp(speaker.distanceReference, 0.001, 100_000, 1),
    distanceMaximum: clamp(speaker.distanceMaximum, 0, 1_000_000, 0),
    coneInnerAngle,
    coneOuterAngle: Math.max(
      coneInnerAngle,
      clamp(speaker.coneOuterAngle, 0, Math.PI * 2, Math.PI),
    ),
    coneOuterVolume: clamp(speaker.coneOuterVolume, 0, 1, 0),
  };
}
