import type { BlenderCamera } from './scene-types';

export function defaultCamera(): BlenderCamera {
  return {
    type: 'perspective',
    focalLength: 50,
    sensorWidth: 36,
    sensorHeight: 24,
    sensorFit: 'horizontal',
    shiftX: 0,
    shiftY: 0,
    clipStart: 0.1,
    clipEnd: 100,
    orthoScale: 6,
    useDepthOfField: false,
    focusDistance: 10,
    fStop: 2.8,
    apertureBlades: 0,
    apertureRotation: 0,
    apertureRatio: 1,
    passepartoutAlpha: 0.5,
    showSafeAreas: false,
    backgroundImages: [],
  };
}
