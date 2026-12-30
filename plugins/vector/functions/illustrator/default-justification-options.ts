import type { JustificationOptions } from './model';

export const defaultJustificationOptions = (): JustificationOptions => ({
  wordSpacingMin: 80,
  wordSpacingDesired: 100,
  wordSpacingMax: 133,
  letterSpacingMin: 0,
  letterSpacingDesired: 0,
  letterSpacingMax: 0,
  glyphScalingMin: 100,
  glyphScalingDesired: 100,
  glyphScalingMax: 100,
  autoLeadingPercent: 120,
  singleWordJustify: 'justify-all',
});
