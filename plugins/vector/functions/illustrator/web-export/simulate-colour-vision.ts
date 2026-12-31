import { colorToRgba01 } from '../color-to-rgba01';
import { rgba01ToHex } from '../rgba01-to-hex';
import { type ColourVisionType, VISION_MATRICES } from './web-export-types';

/** Colour-vision simulation preview for one colour (parity §24). */
export function simulateColourVision(color: string, type: ColourVisionType): string {
  const { r, g, b } = colorToRgba01(color);
  const m = VISION_MATRICES[type];
  return rgba01ToHex({
    r: m[0] * r + m[1] * g + m[2] * b,
    g: m[3] * r + m[4] * g + m[5] * b,
    b: m[6] * r + m[7] * g + m[8] * b,
    a: 1,
  });
}
