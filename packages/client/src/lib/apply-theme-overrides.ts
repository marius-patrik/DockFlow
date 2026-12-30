import { accentDerivedVars } from './accent-derived-vars';
import type { ThemeOverrides } from './theme';

let appliedNames: string[] = [];

/**
 * Apply overrides for the resolved mode as inline vars on <html>. Clearing
 * previously applied names first means removing an override falls back to
 * the index.css defaults for that mode.
 *
 * Accent precedence: when `accent` is given, accent-derived variables are
 * applied first and explicit theme-editor overrides win per-variable — a
 * variable present in overrides[mode] is never overwritten by the accent
 * derivation (so applying a preset that sets --primary etc. makes the
 * accent setting inert for exactly those variables, until the override is
 * removed). Doing both in this one function also fixes the old ordering
 * bug where clearing previously-applied override names wiped the accent
 * vars settings.ts had just set inline.
 */
export function applyThemeOverrides(
  overrides: ThemeOverrides,
  mode: 'dark' | 'light',
  accent?: string | null,
): void {
  const root = document.documentElement.style;
  for (const name of appliedNames) root.removeProperty(name);
  appliedNames = [];
  const modeOverrides = overrides[mode];
  const entries: [string, string][] = [];
  if (accent) {
    for (const [name, value] of Object.entries(accentDerivedVars(accent, mode))) {
      if (!(name in modeOverrides)) entries.push([name, value]);
    }
  }
  entries.push(...Object.entries(modeOverrides));
  for (const [name, value] of entries) {
    root.setProperty(name, value);
    appliedNames.push(name);
  }
}
