import { trimNumber } from './trim-number';

export function scaleLabel(scale: number): string {
  if (scale >= 1) return `${trimNumber(scale)}:1`;
  return `1:${trimNumber(1 / scale)}`;
}
