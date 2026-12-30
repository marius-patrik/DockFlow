import type { VectorPreferences } from './workspace';

/** UI brightness filter for the canvas surround (stock dark = none). */
export function vectorBrightnessFilter(prefs: VectorPreferences): string | undefined {
  switch (prefs.userInterface.brightness) {
    case 'medium-dark':
      return 'brightness(1.15)';
    case 'medium-light':
      return 'brightness(1.35)';
    case 'light':
      return 'brightness(1.6)';
    default:
      return undefined;
  }
}
