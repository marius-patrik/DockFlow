import type { Vec } from './model';

export const degOf = (v: Vec) => ((Math.atan2(v.y, v.x) * 180) / Math.PI + 360) % 360;
