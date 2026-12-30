import type { Vec } from './model-types';
import { round } from './round';

export const fmt = (v: Vec) => `${round(v.x)} ${round(v.y)}`;
