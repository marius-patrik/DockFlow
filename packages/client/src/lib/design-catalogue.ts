import {
  BACKGROUND_PATTERNS,
  BACKGROUND_STYLES,
  BACKGROUND_TEXTURES,
  COLOR_VARIANTS,
  DESIGN_THEMES,
  EFFECT_VARIANTS,
  FONT_VARIANTS,
  SLIDE_SIZE_PRESETS,
  THEME_COLOR_SLOTS,
} from '@dockflow/plugin-slide/functions/slide-design';

export function designCatalogue() {
  return {
    themes: DESIGN_THEMES,
    colorVariants: COLOR_VARIANTS,
    fontVariants: FONT_VARIANTS,
    effectVariants: EFFECT_VARIANTS,
    backgroundStyles: BACKGROUND_STYLES,
    sizePresets: SLIDE_SIZE_PRESETS,
    patterns: BACKGROUND_PATTERNS,
    textures: BACKGROUND_TEXTURES,
    colorSlots: THEME_COLOR_SLOTS,
  };
}
