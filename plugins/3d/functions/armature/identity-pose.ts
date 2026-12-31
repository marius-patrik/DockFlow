import type { BlenderPoseTransform } from '../scene-types';

export const identityPose = (): BlenderPoseTransform => ({
  location: [0, 0, 0],
  rotation: [0, 0, 0],
  scale: [1, 1, 1],
});
