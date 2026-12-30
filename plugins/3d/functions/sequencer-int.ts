import { clamp } from './sequencer-clamp';

export const int = (value: unknown, min: number, max: number, fallback: number): number =>
  Math.round(clamp(value, min, max, fallback));
