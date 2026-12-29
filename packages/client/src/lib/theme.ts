/**
 * Parametric theming: every styling element in the shell comes from a CSS
 * custom property registered in `theme-registry.ts` (the variable
 * catalogue, split out so the shell chunk carries only this apply/parse
 * logic). `packages/client/src/index.css` carries the dark/light
 * defaults; user overrides (per mode) persist in settings as
 * `appearance.themeVars` and are applied as inline vars on <html>, so
 * Tailwind utilities, shadcn components, Dockview, Monaco, xterm and
 * Mermaid all follow the same variables.
 */

import { normalizeCssColor } from '@/lib/color/normalize-css-color';
import { accentInk } from '@/lib/contrast/accent-ink';
import { migrateThemeVars } from '@/lib/migrate-theme-vars';

export type ThemeVarType = 'color' | 'length' | 'number' | 'font' | 'shadow' | 'text';

export interface ThemeVariable {
  /** CSS custom property name, e.g. --background */
  name: string;
  label: string;
  group: string;
  type: ThemeVarType;
  dark: string;
  light: string;
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  unit?: string;
}

export interface ThemeOverrides {
  preset?: string | undefined;
  dark: Record<string, string>;
  light: Record<string, string>;
}

export const EMPTY_THEME_OVERRIDES: ThemeOverrides = { dark: {}, light: {} };

export function parseThemeOverrides(raw: unknown): ThemeOverrides {
  if (!raw || typeof raw !== 'object') return { dark: {}, light: {} };
  const candidate = raw as Partial<ThemeOverrides>;
  const clean = (value: unknown): Record<string, string> => {
    if (!value || typeof value !== 'object') return {};
    return migrateThemeVars(
      Object.fromEntries(
        Object.entries(value as Record<string, unknown>).filter(
          ([key, entry]) => key.startsWith('--') && typeof entry === 'string',
        ),
      ) as Record<string, string>,
    );
  };
  return {
    preset: typeof candidate.preset === 'string' ? candidate.preset : undefined,
    dark: clean(candidate.dark),
    light: clean(candidate.light),
  };
}

/** Effective value of a variable for a mode (override or registry default). */
export function themeValue(
  variable: ThemeVariable,
  mode: 'dark' | 'light',
  overrides: ThemeOverrides,
): string {
  return overrides[mode][variable.name] ?? variable[mode];
}

let appliedNames: string[] = [];

/**
 * Theme variables derived from the accent colour setting
 * (appearance.accentColor). The accent drives primary/active surfaces:
 * primary buttons, switches/sliders/checkboxes/progress (bg-primary),
 * focus rings (--ring), menu + pinned-item hover/active
 * tints (--accent / --sidebar-accent), text selection, chart-1 and group
 * controls. Tints are color-mix()ed against the mode's own surfaces
 * (var(--background) / var(--sidebar) / var(--secondary)), so they follow
 * light/dark and any surface overrides. Foreground ink is measured
 * against the accent (packages/client/src/lib/contrast/accent-ink) so saturated
 * mid-lightness hues keep AA text; the focus ring keeps the accent hue
 * with lightness clamped into the band that stays visible on the
 * mode's background (a near-black accent in dark mode, or near-white
 * in light, would otherwise paint an invisible ring).
 * --dockflow-accent / -foreground / -hover expose the raw
 * setting for components; prefer --primary in new code so theme presets
 * that override --primary keep control of the look.
 */
export function accentDerivedVars(accent: string, mode: 'dark' | 'light'): Record<string, string> {
  const dark = mode === 'dark';
  const contrastInk = accentInk(accent);
  const ring = dark
    ? `oklch(from ${accent} clamp(0.62, l, 0.88) min(c, 0.18) h)`
    : `oklch(from ${accent} clamp(0.32, l, 0.52) min(c, 0.18) h)`;
  return {
    '--dockflow-accent': accent,
    '--dockflow-accent-foreground': contrastInk,
    // --dockflow-accent-hover is defined in index.css from --primary, so a
    // --primary theme override re-derives the hover shade too.
    '--primary': accent,
    '--primary-foreground': contrastInk,
    '--ring': ring,
    '--sidebar-primary': accent,
    '--sidebar-primary-foreground': contrastInk,
    '--sidebar-ring': ring,
    // Hover/active tints: strong enough to read as "the accent", weak
    // enough that --accent-foreground / --sidebar-accent-foreground (left
    // untouched) stay readable on top.
    '--accent': `color-mix(in oklch, ${accent} ${dark ? 26 : 16}%, var(--background))`,
    '--sidebar-accent': `color-mix(in oklch, ${accent} ${dark ? 30 : 18}%, var(--sidebar))`,
    '--group-control-active-background': `color-mix(in oklch, ${accent} ${
      dark ? 28 : 18
    }%, var(--secondary))`,
    '--selection': `color-mix(in oklch, ${accent} ${dark ? 45 : 35}%, transparent)`,
    '--chart-1': accent,
  };
}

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

/** Read a theme variable's computed value (for Monaco/xterm/Mermaid). */
export function computedThemeVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/**
 * Theme variable as #rrggbb[aa] for canvas consumers (Monaco, xterm,
 * Mermaid) that reject short hex / oklch / rgba. Resolves var() chains,
 * expands #rgb/#rgba, converts oklch/rgba, falls back safely.
 */
export function themeColorHex(name: string, fallback: string): string {
  let value = computedThemeVar(name);
  for (let depth = 0; depth < 5; depth++) {
    const ref = value.match(/^var\(\s*(--[\w-]+)\s*(?:,[^)]*)?\)$/);
    if (!ref) break;
    value = computedThemeVar(ref[1] ?? '');
  }
  return normalizeCssColor(value, fallback);
}
