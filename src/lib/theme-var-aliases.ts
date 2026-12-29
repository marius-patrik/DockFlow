/**
 * Renamed theme variables: old name -> current name. Old names are
 * read aliases only (saved overrides, imported/user profile layers,
 * per-profile snapshots); everything writes the current name, and
 * `migrateThemeVars` rewrites stored records on read so storage
 * self-heals on the next save. A rename lands here in the same change
 * that renames the registry entry — never keep both names registered.
 * See .agents/notes/requirements/styling-engine.md §A.
 */
export const THEME_VAR_ALIASES: Readonly<Record<string, string>> = {};
