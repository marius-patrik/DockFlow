import { colorToRgba01 } from './color-to-rgba01';
import type { ColourTableEntry } from './web-depth';

const hueOf = (colour: string): number => {
  const { r, g, b } = colorToRgba01(colour);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (((h * 60) % 360) + 360) % 360;
};

const luminanceOf = (colour: string): number => {
  const { r, g, b } = colorToRgba01(colour);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export function sortColourTable(
  table: ColourTableEntry[],
  by: 'hue' | 'luminance' | 'popularity',
): ColourTableEntry[] {
  const key =
    by === 'hue'
      ? (e: ColourTableEntry) => hueOf(e.colour)
      : by === 'luminance'
        ? (e: ColourTableEntry) => luminanceOf(e.colour)
        : (e: ColourTableEntry) => -e.count;
  return [...table].sort((a, b) => key(a) - key(b));
}
