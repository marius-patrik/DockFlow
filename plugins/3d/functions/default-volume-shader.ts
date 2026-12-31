import type { BlenderVolume } from './scene-types';

export function defaultVolumeShader(): BlenderVolume['shader'] {
  return {
    densityAttribute: 'density',
    densityScale: 1,
    color: '#ffffff',
    anisotropy: 0,
    absorptionColor: '#000000',
    emissionStrength: 0,
    emissionColor: '#000000',
    blackbodyIntensity: 0,
    temperatureAttribute: 'temperature',
  };
}
