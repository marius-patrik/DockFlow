import type { CadRenderScene } from './render-types';

export function defaultRenderScene(id = 'scene-1', name = 'Render scene'): CadRenderScene {
  return {
    id,
    name,
    environmentId: 'studio',
    environmentRotation: 0,
    exposure: 1,
    backgroundVisible: true,
    ground: { enabled: true, shadowCatcher: true, reflections: true, offsetMm: 0 },
    camera: {
      azimuthDeg: 35,
      elevationDeg: 24,
      distanceScale: 3.2,
      focalLengthMm: 50,
      focusScale: 1,
      aperture: 16,
    },
    resolution: { preset: 'hd', width: 1280, height: 720 },
    transparentBackground: false,
    samples: 1,
  };
}
