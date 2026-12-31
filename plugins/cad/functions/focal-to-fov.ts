import { clamp } from './viewport-clamp';

/** Focal length (mm, 36mm sensor height 24) → vertical fov degrees. */
export function focalToFov(focalLength: number): number {
  return (2 * Math.atan(12 / clamp(focalLength, 10, 300)) * 180) / Math.PI;
}
