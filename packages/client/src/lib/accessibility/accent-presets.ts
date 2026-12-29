/**
 * Colour-blind-safe accent presets (appearance.accentPreset): the
 * Okabe–Ito palette, designed to stay distinguishable under
 * deuteranopia, protanopia and tritanopia. Yellow (#F0E442) and black
 * from the full palette are omitted: yellow fails contrast as an
 * accent on light surfaces, black is not an accent. `custom` keeps
 * appearance.accentColor.
 */
export const ACCENT_PRESETS = {
  custom: null,
  'okabe-blue': '#0072b2',
  'okabe-sky': '#56b4e9',
  'okabe-green': '#009e73',
  'okabe-orange': '#e69f00',
  'okabe-vermillion': '#d55e00',
  'okabe-purple': '#cc79a7',
} as const;

export type AccentPreset = keyof typeof ACCENT_PRESETS;
