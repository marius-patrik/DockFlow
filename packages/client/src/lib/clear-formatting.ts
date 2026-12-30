import { SLIDE_FONT_SIZE } from '@dockflow/plugin-slide/functions/slide-font';
import type { SlideShape, SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';

/** Clear all formatting: theme body font/colour, every character flag off. */
export function clearFormatting(shape: SlideShape, theme: SlideTheme): SlideShape {
  return {
    ...shape,
    fontFamily: theme.bodyFont,
    fontSize: SLIDE_FONT_SIZE.heading,
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    baseline: 'none',
    baselineOffsetPct: 0,
    highlight: 'transparent',
    charSpacingPt: 0,
    caps: 'none',
    equalizeHeight: false,
    textShadow: false,
    textOutline: false,
    textGlow: false,
    textReflection: false,
    textRotation3d: 0,
    kerning: true,
    ligatures: 'standard',
    numberForm: 'default',
    numberSpacing: 'default',
    stylisticSet: 0,
    color: theme.text,
  };
}
