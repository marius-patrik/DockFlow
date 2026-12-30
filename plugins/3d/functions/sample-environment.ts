import type { ImageSampleOptions } from './images';
import { sampleImage } from './sample-image';
import type { BlenderImage, Vec3 } from './scene-types';

/** Equirectangular environment sample from a direction vector. */
export function sampleEnvironment(
  image: BlenderImage,
  direction: Vec3,
  options: ImageSampleOptions = {},
): { color: Vec3; alpha: number } {
  const len = Math.hypot(direction[0], direction[1], direction[2]) || 1;
  const [x, y, z] = [direction[0] / len, direction[1] / len, direction[2] / len];
  const u = 0.5 + Math.atan2(x, -z) / (2 * Math.PI);
  const v = 0.5 + Math.asin(Math.min(1, Math.max(-1, y))) / Math.PI;
  return sampleImage(image, [u, v], { extension: 'repeat', ...options });
}
