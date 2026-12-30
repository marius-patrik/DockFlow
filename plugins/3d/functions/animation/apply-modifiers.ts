import type { BlenderFCurve, BlenderKeyframe } from '../scene-types';
import { clamp } from './clamp';
import { evaluateCurve } from './evaluate-curve';
import { finite } from './finite';

export function applyModifiers(curve: BlenderFCurve, frame: number, input: number): number {
  let value = input;
  for (const modifier of curve.modifiers) {
    if (modifier.mute) continue;
    const p = modifier.params ?? [];
    switch (modifier.type) {
      case 'generator': {
        let sum = 0;
        p.forEach((coef, i) => {
          sum += finite(coef, 0) * frame ** i;
        });
        value = modifier.mode === 'additive' ? value + sum : sum;
        break;
      }
      case 'builtIn': {
        const amp = finite(p[0], 1),
          phase = finite(p[1], 0);
        const wave = modifier.mode === 'cosine' ? Math.cos(frame + phase) : Math.sin(frame + phase);
        value = modifier.mode?.endsWith('Additive') ? value + amp * wave : amp * wave;
        break;
      }
      case 'cycles': {
        const keys = curve.keyframes;
        if (keys.length > 1) {
          const start = (keys[0] as BlenderKeyframe).frame;
          const span = (keys[keys.length - 1] as BlenderKeyframe).frame - start;
          if (span > 0 && (frame < start || frame > start + span)) {
            const wrapped = start + ((((frame - start) % span) + span) % span);
            const base: BlenderFCurve = { ...curve, modifiers: [] };
            value = evaluateCurve(base, wrapped);
          }
        }
        break;
      }
      case 'noise': {
        const scale = Math.max(0.001, finite(p[0], 1)),
          strength = finite(p[1], 1);
        const offset = finite(p[2], 0),
          seed = finite(p[3], 0);
        const n = Math.sin((frame * scale + offset) * 12.9898 + seed * 78.233) * 43758.5453;
        value += ((n - Math.floor(n)) * 2 - 1) * strength;
        break;
      }
      case 'limits':
        value = clamp(value, finite(p[2], -Infinity), finite(p[3], Infinity));
        break;
      case 'stepped': {
        const size = Math.max(1, finite(p[0], 2)),
          offset = finite(p[1], 0);
        const stepped = Math.floor((frame - offset) / size) * size + offset;
        value = evaluateCurve(
          { ...curve, modifiers: curve.modifiers.filter((m) => m !== modifier) },
          stepped,
        );
        break;
      }
    }
  }
  return value;
}
