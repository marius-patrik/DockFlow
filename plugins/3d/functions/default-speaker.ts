import type { BlenderSpeaker } from './scene-types';

export function defaultSpeaker(): BlenderSpeaker {
  return {
    soundAssetId: null,
    volume: 1,
    pitch: 1,
    muted: false,
    distanceModel: 'inverse',
    attenuation: 1,
    distanceReference: 1,
    distanceMaximum: 0,
    coneInnerAngle: Math.PI,
    coneOuterAngle: Math.PI,
    coneOuterVolume: 0,
  };
}
