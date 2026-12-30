import type { CadPreferences } from '../cad-types';

/** Viewport colours: CAD overrides win, else the theme stack values. */
export function resolveViewportColours(
  preferences: CadPreferences,
  theme: { background: string; edge: string },
) {
  return {
    background: preferences.viewportBackground || theme.background,
    edge: preferences.viewportEdgeColour || theme.edge,
    followsTheme: !preferences.viewportBackground && !preferences.viewportEdgeColour,
  };
}
