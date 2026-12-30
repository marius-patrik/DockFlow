import type { BlenderAction } from '../scene-types';
import { uid } from './uid';

export function upsertKey(
  action: BlenderAction,
  dataPath: string,
  arrayIndex: number,
  frame: number,
  value: number,
  replaceOnly: boolean,
): boolean {
  let curve = action.curves.find(
    (entry) => entry.dataPath === dataPath && entry.arrayIndex === arrayIndex,
  );
  if (!curve) {
    if (replaceOnly) return false;
    curve = {
      id: uid('curve'),
      dataPath,
      arrayIndex,
      group: '',
      mute: false,
      extrapolation: 'constant',
      keyframes: [],
      modifiers: [],
    };
    action.curves.push(curve);
  }
  const existing = curve.keyframes.find((key) => key.frame === frame);
  if (existing) existing.value = value;
  else if (!replaceOnly || curve.keyframes.length) {
    curve.keyframes.push({
      frame,
      value,
      type: 'keyframe',
      interpolation: 'bezier',
      easing: 'auto',
      easingMode: 'inOut',
      handleLeft: [frame - 1, value],
      handleRight: [frame + 1, value],
      handleType: 'autoClamped',
    });
    curve.keyframes.sort((a, b) => a.frame - b.frame);
  } else return false;
  return true;
}
