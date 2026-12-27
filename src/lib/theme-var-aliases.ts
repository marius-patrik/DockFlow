/**
 * Renamed theme variables: old name -> current name. Old names are
 * read aliases only (saved overrides, imported/user profile layers,
 * per-profile snapshots); everything writes the current name, and
 * `migrateThemeVars` rewrites stored records on read so storage
 * self-heals on the next save. A rename lands here in the same change
 * that renames the registry entry — never keep both names registered.
 * See docs/STYLING-ENGINE.md §A.
 */
import { LEGACY_ICON_SIZE_VAR_ALIASES } from '@/lib/icon-sizes';

export const THEME_VAR_ALIASES: Readonly<Record<string, string>> = {
  '--window-control-foreground': '--window-control-glyph-foreground',
  '--window-control-hover-background': '--window-control-button-hover-background',
  '--window-control-size': '--window-control-disc-size',
  // Retired icon-size steps/surfaces -> the three canonical tokens.
  ...LEGACY_ICON_SIZE_VAR_ALIASES,
};
