import { THEME_VAR_ALIASES } from '@/lib/theme-var-aliases';

/**
 * Normalise renamed theme variables in one mode's var record: an
 * alias fills its current name only when the current name is absent
 * (an explicit current value always wins), the alias itself is
 * dropped, and `var(--old)` references inside surviving values are
 * rewritten to the current name. Returns the input unchanged (same
 * reference) when no alias is present or referenced.
 */
export function migrateThemeVars(vars: Record<string, string>): Record<string, string> {
  let migrated: Record<string, string> | null = null;
  const ensure = () => {
    migrated ??= { ...vars };
    return migrated;
  };
  for (const [alias, current] of Object.entries(THEME_VAR_ALIASES)) {
    if (alias in vars) {
      const target = ensure();
      if (!(current in target)) target[current] = target[alias] ?? '';
      delete target[alias];
    }
  }
  for (const [name, value] of Object.entries(migrated ?? vars)) {
    let rewritten = value;
    for (const [alias, current] of Object.entries(THEME_VAR_ALIASES)) {
      rewritten = rewritten.replaceAll(`var(${alias})`, `var(${current})`);
      rewritten = rewritten.replaceAll(`var(${alias},`, `var(${current},`);
      rewritten = rewritten.replaceAll(`var( ${alias} )`, `var(${current})`);
      rewritten = rewritten.replaceAll(`var( ${alias},`, `var(${current},`);
    }
    if (rewritten !== value) ensure()[name] = rewritten;
  }
  return migrated ?? vars;
}
