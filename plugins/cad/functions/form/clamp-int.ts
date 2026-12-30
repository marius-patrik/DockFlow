import { finite } from './finite';

export const clampInt = (value: unknown, fallback: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Math.round(finite(value, fallback))));
