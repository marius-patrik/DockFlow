import type { HarmonyRule } from '@/lib/illustrator/colour';
import type { BlendMode } from '@/lib/illustrator/model';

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
