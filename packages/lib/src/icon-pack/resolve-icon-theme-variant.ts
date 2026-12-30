/**
 * VS Code file icon theme variant tables (`light` / `highContrast` in
 * the theme document, stored as `light:` / `highcontrast:` mapping-key
 * prefixes on import). Which table applies is a general appearance
 * choice, not a profile branch: the resolved colour mode picks the
 * light table, and the increase-contrast accessibility switch picks
 * the high-contrast table over it (VS Code likewise has a single
 * highContrast table shared by its dark and light HC themes).
 * Product icon themes carry no variant tables in the VS Code format.
 */
export type IconThemeVariant = 'light' | 'highContrast' | null;

export function resolveIconThemeVariant(input: {
  /** Resolved colour mode (`dark` | `light`), after system/scheduled. */
  resolvedMode: unknown;
  /** `appearance.increaseContrast` setting value. */
  increaseContrast: unknown;
}): IconThemeVariant {
  if (input.increaseContrast === true) return 'highContrast';
  return input.resolvedMode === 'light' ? 'light' : null;
}
