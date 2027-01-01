/**
 * Per-surface colour settings (editor/terminal background and
 * foreground) as theme-variable overrides. Each setting defaults to
 * empty, meaning "follow the app theme": the variable's registered
 * default is a var() chain into the shell palette
 * (--editor-background: var(--background),
 * --terminal-background: var(--background), …), so no override is
 * stamped and the surface tracks profile/accent/mode changes. A
 * non-empty setting pins just that surface. Clearing a setting back
 * to empty restores the theme-override value when one exists, and
 * removes the inline property otherwise, so a stale pin never
 * survives.
 */
export const SURFACE_COLOR_SETTINGS: readonly (readonly [string, string])[] = [
  ['editor.backgroundColor', '--editor-background'],
  ['editor.foregroundColor', '--editor-foreground'],
  ['terminal.backgroundColor', '--terminal-background'],
  ['terminal.foregroundColor', '--terminal-foreground'],
];

/** Variable -> value to stamp, or null to remove the inline property. */
export function resolveSurfaceColorVars(
  values: Record<string, unknown>,
  themeOverrides: Record<string, string>,
): Record<string, string | null> {
  const vars: Record<string, string | null> = {};
  for (const [key, variable] of SURFACE_COLOR_SETTINGS) {
    const value = values[key];
    if (typeof value === 'string' && value.trim()) {
      vars[variable] = value.trim();
    } else if (variable in themeOverrides) {
      vars[variable] = themeOverrides[variable] ?? null;
    } else {
      vars[variable] = null;
    }
  }
  return vars;
}
