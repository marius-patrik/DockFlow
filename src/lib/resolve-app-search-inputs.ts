/**
 * App search inputs are a preference separate from omnibar placement
 * (Patrik 2026-12-29): 'always' shows an app's own search/filter input
 * even when the omnibar is placed (both at once), 'never' hides it
 * (search lives in the omnibar), 'auto' shows it only when no omnibar
 * is visible.
 */
export type AppSearchInputsMode = 'auto' | 'always' | 'never';

export function resolveAppSearchInputsMode(value: unknown): AppSearchInputsMode {
  return value === 'always' || value === 'never' ? value : 'auto';
}
