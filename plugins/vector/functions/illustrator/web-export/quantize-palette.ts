import { colorToRgba01 } from '../color-to-rgba01';
import { rgba01ToHex } from '../rgba01-to-hex';
import type { PaletteMethod } from './web-export-types';

/**
 * Save for Web palette reduction over the document's used colours.
 * Perceptual/selective/adaptive rank by frequency + colour distance
 * (median-cut); web snaps to the 216-colour web palette.
 */
export function quantizePalette(
  colors: string[],
  count: number,
  method: PaletteMethod,
): { palette: string[]; mapping: Record<string, string> } {
  const unique = [...new Set(colors.map((c) => c.toLowerCase()))];
  const target = Math.max(2, Math.min(256, count));
  if (method === 'web') {
    const snap = (v: number) => Math.round((v * 255) / 51) * 51;
    const mapping: Record<string, string> = {};
    for (const color of unique) {
      const { r, g, b } = colorToRgba01(color);
      mapping[color] = rgba01ToHex({
        r: snap(r) / 255,
        g: snap(g) / 255,
        b: snap(b) / 255,
        a: 1,
      });
    }
    return { palette: [...new Set(Object.values(mapping))].slice(0, target), mapping };
  }
  // Median-cut in RGB (perceptual weights green highest).
  interface Box {
    colors: string[];
  }
  const channel = (color: string, ch: number) => {
    const { r, g, b } = colorToRgba01(color);
    return [r * 0.9, g * 1.2, b * 0.7][ch] ?? 0;
  };
  let boxes: Box[] = [{ colors: unique }];
  while (boxes.length < target) {
    let splitIndex = -1;
    let splitRange = 0;
    let splitChannel = 0;
    boxes.forEach((box, i) => {
      if (box.colors.length < 2) return;
      for (let ch = 0; ch < 3; ch++) {
        const values = box.colors.map((c) => channel(c, ch));
        const range = Math.max(...values) - Math.min(...values);
        if (range > splitRange) {
          splitRange = range;
          splitIndex = i;
          splitChannel = ch;
        }
      }
    });
    if (splitIndex < 0) break;
    const box = boxes[splitIndex];
    if (box === undefined) break;
    const sorted = [...box.colors].sort(
      (a, b) => channel(a, splitChannel) - channel(b, splitChannel),
    );
    const mid = Math.floor(sorted.length / 2);
    boxes = [
      ...boxes.slice(0, splitIndex),
      { colors: sorted.slice(0, mid) },
      { colors: sorted.slice(mid) },
      ...boxes.slice(splitIndex + 1),
    ];
  }
  const palette: string[] = [];
  const mapping: Record<string, string> = {};
  for (const box of boxes) {
    if (box.colors.length === 0) continue;
    const avg = box.colors.reduce(
      (acc, color) => {
        const { r, g, b } = colorToRgba01(color);
        return { r: acc.r + r, g: acc.g + g, b: acc.b + b };
      },
      { r: 0, g: 0, b: 0 },
    );
    const representative =
      method === 'selective' && box.colors.length > 1
        ? (box.colors[0] ?? '#000000')
        : rgba01ToHex({
            r: avg.r / box.colors.length,
            g: avg.g / box.colors.length,
            b: avg.b / box.colors.length,
            a: 1,
          });
    palette.push(representative);
    for (const color of box.colors) mapping[color] = representative;
  }
  return { palette, mapping };
}
