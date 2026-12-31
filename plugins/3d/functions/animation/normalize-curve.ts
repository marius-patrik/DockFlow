import type { BlenderFCurve } from '../scene-types';
import { clamp } from './clamp';
import { finite } from './finite';
import { uid } from './uid';

export function normalizeCurve(curve: BlenderFCurve): void {
  curve.id = curve.id || uid('curve');
  curve.dataPath = String(curve.dataPath || '').slice(0, 300);
  curve.arrayIndex = clamp(Math.round(finite(curve.arrayIndex, 0)), 0, 15);
  curve.keyframes = (Array.isArray(curve.keyframes) ? curve.keyframes : [])
    .map((key) => ({
      ...key,
      frame: finite(key.frame, 1),
      value: finite(key.value, 0),
      handleLeft: [
        finite(key.handleLeft?.[0], finite(key.frame, 1) - 1),
        finite(key.handleLeft?.[1], finite(key.value, 0)),
      ] as [number, number],
      handleRight: [
        finite(key.handleRight?.[0], finite(key.frame, 1) + 1),
        finite(key.handleRight?.[1], finite(key.value, 0)),
      ] as [number, number],
    }))
    .sort((a, b) => a.frame - b.frame)
    .filter((key, index, all) => index === 0 || key.frame !== all[index - 1]?.frame);
  curve.modifiers = Array.isArray(curve.modifiers) ? curve.modifiers : [];
}
