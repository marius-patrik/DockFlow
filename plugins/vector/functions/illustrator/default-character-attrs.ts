import type { CharacterAttrs } from './model';
import { ILLUSTRATOR_TEXT_FONT_SIZE } from './text';

export const defaultCharacterAttrs = (
  fontSize: number = ILLUSTRATOR_TEXT_FONT_SIZE.point,
): CharacterAttrs => ({
  fontFamily: 'Noto Sans',
  fontSize,
  leading: 0,
  tracking: 0,
  baselineShift: 0,
  horizontalScale: 100,
  verticalScale: 100,
  rotation: 0,
  caps: 'none',
  position: 'normal',
  underline: false,
  strikethrough: false,
  kerning: 'metrics',
  features: {},
  variations: {},
});
