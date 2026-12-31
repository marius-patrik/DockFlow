import type { BlenderLight, LightType } from './scene-types';

export function defaultLight(type: LightType = 'point'): BlenderLight {
  return {
    type,
    energy: type === 'sun' ? 1 : 1000,
    color: '#ffffff',
    radius: type === 'area' ? 1 : 0.1,
    shape: 'square',
    sizeY: 1,
    spotSize: Math.PI / 3,
    spotBlend: 0.15,
    shadow: true,
    shadowRadius: 1,
    useCustomDistance: false,
    cutoffDistance: 0,
    specularFactor: 1,
  };
}
