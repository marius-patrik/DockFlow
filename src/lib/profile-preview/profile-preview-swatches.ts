/**
 * Preview swatches for a profile card (UX §7: profile stack preview
 * before apply): the colour layer's own surface/primary/status vars
 * for its declared mode, so the card shows the look it will apply
 * without applying it. Vars the layer leaves unset fall back to the
 * registry defaults for the mode (the Dockflow profile is exactly
 * those defaults), so the strip is the look that will apply. Values
 * are sanitised (short, no CSS syntax breakers) because they land in
 * inline styles; a profile with no colour layer previews empty.
 */
import { THEME_VARIABLES } from '../theme-registry';
export interface ProfilePreviewSwatch {
  label: string;
  value: string;
}

const SWATCH_VARS: [string, string][] = [
  ['Background', '--background'],
  ['Card', '--card'],
  ['Primary', '--primary'],
  ['Accent', '--accent'],
  ['Success', '--success'],
  ['Warning', '--warning'],
  ['Danger', '--destructive'],
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanColour(value: unknown): string | null {
  return typeof value === 'string' &&
    value.length > 0 &&
    value.length <= 64 &&
    !/[;{}<>]/.test(value)
    ? value
    : null;
}

export function profilePreviewSwatches(
  colorLayerSettings: Record<string, unknown> | undefined,
): ProfilePreviewSwatch[] {
  if (!colorLayerSettings) return [];
  const mode = colorLayerSettings['appearance.theme'] === 'light' ? 'light' : 'dark';
  const themeVars = colorLayerSettings['appearance.themeVars'];
  const modeVars = isRecord(themeVars) && isRecord(themeVars[mode]) ? themeVars[mode] : {};
  const accent = cleanColour(colorLayerSettings['appearance.accentColor']);
  const swatches: ProfilePreviewSwatch[] = [];
  for (const [label, name] of SWATCH_VARS) {
    const fallback = THEME_VARIABLES.find((variable) => variable.name === name)?.[mode];
    const value =
      cleanColour(modeVars[name]) ??
      (name === '--primary' ? accent : null) ??
      cleanColour(fallback);
    if (value) swatches.push({ label, value });
  }
  return swatches;
}
