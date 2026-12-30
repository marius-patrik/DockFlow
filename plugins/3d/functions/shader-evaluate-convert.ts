import { asColor } from './as-color';
import { asFloat } from './as-float';
import { asVector } from './as-vector';
import type { Value } from './shader-evaluate-shared';

export function convert(value: Value, type: 'shader' | 'color' | 'float' | 'vector'): Value {
  if (value.kind === type) return value;
  if (type === 'float') return { kind: 'float', value: asFloat(value, 0) };
  if (type === 'color') return { kind: 'color', value: asColor(value, [0, 0, 0]) };
  if (type === 'vector') return { kind: 'vector', value: asVector(value, [0, 0, 0]) };
  return value;
}
