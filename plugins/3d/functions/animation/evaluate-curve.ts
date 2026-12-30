import type { BlenderFCurve, BlenderKeyframe } from '../scene-types';
import { applyModifiers } from './apply-modifiers';
import { bezierY } from './bezier-y';
import { easeValue } from './ease-value';

export function evaluateCurve(curve: BlenderFCurve, frame: number): number {
  const keys = curve.keyframes;
  if (!keys.length) return applyModifiers(curve, frame, 0);
  const first = keys[0] as BlenderKeyframe;
  const last = keys[keys.length - 1] as BlenderKeyframe;
  let value: number;
  if (frame <= first.frame) {
    value =
      curve.extrapolation === 'linear' && keys.length > 1
        ? first.value +
          (((keys[1] as BlenderKeyframe).value - first.value) /
            Math.max(1e-9, (keys[1] as BlenderKeyframe).frame - first.frame)) *
            (frame - first.frame)
        : first.value;
  } else if (frame >= last.frame) {
    const prev = keys[keys.length - 2];
    value =
      curve.extrapolation === 'linear' && prev
        ? last.value +
          ((last.value - prev.value) / Math.max(1e-9, last.frame - prev.frame)) *
            (frame - last.frame)
        : last.value;
  } else {
    const index = keys.findIndex((key) => key.frame > frame) - 1;
    const a = keys[index] as BlenderKeyframe;
    const b = keys[index + 1] as BlenderKeyframe;
    const t = (frame - a.frame) / (b.frame - a.frame);
    if (a.interpolation === 'constant') value = a.value;
    else if (a.interpolation === 'bezier' && a.easing === 'auto') value = bezierY(a, b, frame);
    else value = a.value + (b.value - a.value) * easeValue(a.easing, a.easingMode, t);
  }
  return applyModifiers(curve, frame, value);
}
