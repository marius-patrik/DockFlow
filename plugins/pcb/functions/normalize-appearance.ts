import { BOARD_THEMES, HEX } from './board-appearance';
import { clamp01 } from './board-appearance-clamp01';
import type { BoardAppearance } from './board-setup';
import { defaultAppearance } from './default-appearance';

export function normalizeAppearance(input: Partial<BoardAppearance> | undefined): BoardAppearance {
  const base = defaultAppearance();
  if (!input || typeof input !== 'object') return base;
  const colours: Record<string, string> = {};
  for (const [layer, hex] of Object.entries(input.customColours ?? {}))
    if (typeof hex === 'string' && HEX.test(hex)) colours[layer] = hex.toLowerCase();
  const opacity: Record<string, number> = {};
  for (const [layer, value] of Object.entries(input.opacity ?? {}))
    if (typeof value === 'number') opacity[layer] = clamp01(value);
  return {
    themeId:
      BOARD_THEMES.some((theme) => theme.id === input.themeId) || input.themeId === 'custom'
        ? (input.themeId as string)
        : base.themeId,
    customColours: colours,
    opacity,
    highContrast: input.highContrast === true,
    soloLayer: typeof input.soloLayer === 'string' && input.soloLayer ? input.soloLayer : null,
    favourites: Array.isArray(input.favourites)
      ? [...new Set(input.favourites.filter((entry) => typeof entry === 'string'))]
      : [],
  };
}
