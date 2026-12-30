import { clamp } from './clamp';

export function rgbToHex(rgb: [number, number, number]): string {
  const channel = (value: number) =>
    Math.round(clamp(value, 0, 1, 0) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${rgb.map(channel).join('')}`;
}
