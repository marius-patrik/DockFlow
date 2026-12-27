/**
 * UI scale (appearance.uiScale, percent): whole-interface zoom,
 * independent of browser zoom. Steps mirror VS Code's zoom levels.
 */
export const UI_SCALE_STEPS = [80, 90, 100, 110, 125, 150] as const;
export const UI_SCALE_MIN = 80;
export const UI_SCALE_MAX = 150;
export const UI_SCALE_DEFAULT = 100;

/** Clamp any stored/imported value into range; junk resolves to 100. */
export function resolveUiScale(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return UI_SCALE_DEFAULT;
  return Math.min(UI_SCALE_MAX, Math.max(UI_SCALE_MIN, Math.round(value)));
}
