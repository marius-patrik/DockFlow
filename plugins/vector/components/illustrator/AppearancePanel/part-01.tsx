import type { HarmonyRule } from '../../../functions/illustrator/colour';
import type { BlendMode } from '../../../functions/illustrator/model';

export const BLEND_MODES: BlendMode[] = [
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'difference',
  'hue',
  'saturation',
  'color',
  'luminosity',
];

export const HARMONY_RULES: HarmonyRule[] = [
  'complementary',
  'analogous',
  'monochromatic',
  'triad',
  'tetrad',
  'shades',
];
