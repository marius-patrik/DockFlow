import type { BlenderPoseTransform } from '../scene-types';
import { vec } from './vec';

export function normalizePose(raw: unknown): BlenderPoseTransform {
  const pose = (raw ?? {}) as Partial<BlenderPoseTransform>;
  return {
    location: vec(pose.location, [0, 0, 0]),
    rotation: vec(pose.rotation, [0, 0, 0]),
    scale: vec(pose.scale, [1, 1, 1]),
  };
}
