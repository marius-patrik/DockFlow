import type { BlenderGreasePencilKeyframe, BlenderGreasePencilLayer } from '../scene-types';

/** Keyframe holding at a frame (last key at or before it). */
export function keyframeAt(
  layer: BlenderGreasePencilLayer,
  frame: number,
): BlenderGreasePencilKeyframe | null {
  let held: BlenderGreasePencilKeyframe | null = null;
  for (const keyframe of layer.keyframes) {
    if (keyframe.frame <= frame) held = keyframe;
    else break;
  }
  return held;
}
