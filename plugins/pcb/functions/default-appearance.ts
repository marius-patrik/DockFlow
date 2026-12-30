import type { BoardAppearance } from './board-setup';

export function defaultAppearance(): BoardAppearance {
  return {
    themeId: 'kicad-default',
    customColours: {},
    opacity: {},
    highContrast: false,
    soloLayer: null,
    favourites: [],
  };
}
