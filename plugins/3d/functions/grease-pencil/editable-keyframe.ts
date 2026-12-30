import type { BlenderGreasePencilKeyframe, BlenderGreasePencilLayer } from '../scene-types';
import { clone } from './clone';
import { keyframeAt } from './keyframe-at';

export function editableKeyframe(
  layer: BlenderGreasePencilLayer,
  frame: number,
): BlenderGreasePencilKeyframe {
  if (layer.lock) throw new Error(`Layer ${layer.name} is locked`);
  let keyframe = layer.keyframes.find((entry) => entry.frame === frame);
  if (!keyframe) {
    const held = keyframeAt(layer, frame);
    keyframe = {
      frame,
      type: 'keyframe',
      blank: false,
      selected: true,
      strokes: held ? clone(held.strokes) : [],
    };
    layer.keyframes.push(keyframe);
    layer.keyframes.sort((a, b) => a.frame - b.frame);
  }
  keyframe.blank = false;
  return keyframe;
}
