import { clamp } from './scene-objects-clamp';
import type { BlenderCamera } from './scene-types';

export function normalizeCamera(camera: BlenderCamera): BlenderCamera {
  const clipStart = clamp(camera.clipStart, 0.001, 10_000, 0.1);
  return {
    ...camera,
    focalLength: clamp(camera.focalLength, 1, 5000, 50),
    sensorWidth: clamp(camera.sensorWidth, 0.1, 1000, 36),
    sensorHeight: clamp(camera.sensorHeight, 0.1, 1000, 24),
    shiftX: clamp(camera.shiftX, -10, 10, 0),
    shiftY: clamp(camera.shiftY, -10, 10, 0),
    clipStart,
    clipEnd: Math.max(clipStart + 0.001, clamp(camera.clipEnd, 0.002, 1_000_000, 100)),
    orthoScale: clamp(camera.orthoScale, 0.001, 100_000, 6),
    focusDistance: clamp(camera.focusDistance, 0, 100_000, 10),
    fStop: clamp(camera.fStop, 0.1, 256, 2.8),
    apertureBlades: Math.round(clamp(camera.apertureBlades, 0, 32, 0)),
    apertureRotation: clamp(camera.apertureRotation, -Math.PI * 4, Math.PI * 4, 0),
    apertureRatio: clamp(camera.apertureRatio, 0.01, 100, 1),
    passepartoutAlpha: clamp(camera.passepartoutAlpha, 0, 1, 0.5),
    backgroundImages: camera.backgroundImages.slice(0, 32).map((image) => ({
      ...image,
      opacity: clamp(image.opacity, 0, 1, 1),
    })),
  };
}
