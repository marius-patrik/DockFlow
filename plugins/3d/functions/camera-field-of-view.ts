import type { BlenderCamera } from './scene-types';

/** Horizontal/vertical field of view (radians) from focal length and
 * sensor size, honouring sensor fit at the given frame aspect. */
export function cameraFieldOfView(
  camera: BlenderCamera,
  aspect = 16 / 9,
): { horizontal: number; vertical: number } {
  const fit =
    camera.sensorFit === 'auto' ? (aspect >= 1 ? 'horizontal' : 'vertical') : camera.sensorFit;
  const horizontal =
    fit === 'horizontal'
      ? 2 * Math.atan(camera.sensorWidth / (2 * camera.focalLength))
      : 2 * Math.atan((camera.sensorHeight * aspect) / (2 * camera.focalLength));
  const vertical = 2 * Math.atan(Math.tan(horizontal / 2) / aspect);
  return { horizontal, vertical };
}
