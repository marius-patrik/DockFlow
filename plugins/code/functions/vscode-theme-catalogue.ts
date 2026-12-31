/**
 * VS Code bundled colour-theme catalogue (parity §17, PLAN 82): the
 * six themes VS Code ships — Dark Modern (default), Dark+, Light
 * Modern, Light+, Dark High Contrast, Light High Contrast — as data,
 * plus validation of a catalogue and an audit of one theme's colour
 * keys against VSCODE_COLOR_MAP. Pure, shared client/server;
 * shipping each theme's full colour set as a selectable profile and
 * capturing the reference VS Code frame remain.
 *
 * Fail-closed with named issues: a catalogue missing a bundled
 * theme, carrying a duplicate id/label, or with no single default
 * is reported, never silently accepted; a theme colour key with no
 * Dockflow var is named unmapped, never dropped.
 */

import { VSCODE_COLOR_MAP } from '@dockflow/lib/vscode-color-map';

export type VscodeThemeType = 'dark' | 'light' | 'hc-dark' | 'hc-light';

export interface VscodeThemeEntry {
  /** VS Code theme id, as in `workbench.colorTheme`. */
  id: string;
  label: string;
  type: VscodeThemeType;
  /** The theme a fresh VS Code install starts in. */
  isDefault?: boolean | undefined;
}

/** The bundled themes, in VS Code's picker order. */
export const VSCODE_BUNDLED_THEMES: VscodeThemeEntry[] = [
  { id: 'Default Dark Modern', label: 'Dark Modern', type: 'dark', isDefault: true },
  { id: 'Default Dark+', label: 'Dark+', type: 'dark' },
  { id: 'Default Light Modern', label: 'Light Modern', type: 'light' },
  { id: 'Default Light+', label: 'Light+', type: 'light' },
  { id: 'Default High Contrast', label: 'Dark High Contrast', type: 'hc-dark' },
  { id: 'Default High Contrast Light', label: 'Light High Contrast', type: 'hc-light' },
];

export interface ThemeCatalogueIssue {
  code:
    | 'missing-bundled-theme'
    | 'duplicate-id'
    | 'duplicate-label'
    | 'no-default'
    | 'multiple-defaults'
    | 'default-not-dark';
  message: string;
  id?: string | undefined;
}

/** Validate a catalogue against the bundled set and default rules. */
export function validateThemeCatalogue(entries: VscodeThemeEntry[]): ThemeCatalogueIssue[] {
  const issues: ThemeCatalogueIssue[] = [];
  const ids = new Set<string>();
  const labels = new Set<string>();
  for (const entry of entries) {
    if (ids.has(entry.id)) {
      issues.push({
        code: 'duplicate-id',
        message: `Duplicate theme id: ${entry.id}`,
        id: entry.id,
      });
    }
    ids.add(entry.id);
    if (labels.has(entry.label)) {
      issues.push({
        code: 'duplicate-label',
        message: `Duplicate theme label: ${entry.label}`,
        id: entry.id,
      });
    }
    labels.add(entry.label);
  }
  for (const bundled of VSCODE_BUNDLED_THEMES) {
    if (!ids.has(bundled.id)) {
      issues.push({
        code: 'missing-bundled-theme',
        message: `Bundled theme missing from catalogue: ${bundled.label} (${bundled.id})`,
        id: bundled.id,
      });
    }
  }
  const defaults = entries.filter((entry) => entry.isDefault);
  if (defaults.length === 0) {
    issues.push({ code: 'no-default', message: 'Catalogue has no default theme' });
  }
  if (defaults.length > 1) {
    issues.push({
      code: 'multiple-defaults',
      message:
        `Catalogue has ${defaults.length} default themes: ` +
        defaults.map((entry) => entry.id).join(', '),
    });
  }
  const only = defaults[0];
  if (defaults.length === 1 && only && only.type !== 'dark') {
    issues.push({
      code: 'default-not-dark',
      message: `Default theme is not dark like VS Code's: ${only.id}`,
      id: only.id,
    });
  }
  return issues;
}

/** Catalogue grouped for a theme picker, bundled order preserved. */
export function themePickerGroups(
  entries: VscodeThemeEntry[],
): Record<VscodeThemeType, VscodeThemeEntry[]> {
  const groups: Record<VscodeThemeType, VscodeThemeEntry[]> = {
    dark: [],
    light: [],
    'hc-dark': [],
    'hc-light': [],
  };
  for (const entry of entries) groups[entry.type].push(entry);
  return groups;
}

/** Colour keys every bundled theme must define to paint the shell. */
export const CORE_THEME_COLOR_KEYS: string[] = [
  'editor.background',
  'editor.foreground',
  'activityBar.background',
  'sideBar.background',
  'statusBar.background',
  'titleBar.activeBackground',
  'tab.activeBackground',
  'panel.background',
];

export interface ThemeColorAudit {
  /** Keys that resolve through the general colour layer. */
  mapped: string[];
  /** Keys with no Dockflow var yet — named, never dropped. */
  unmapped: string[];
  /** Core keys the theme does not define at all. */
  missingCore: string[];
  /** mapped / total keys defined, 0..1 (1 when the theme defines none). */
  coverage: number;
}

/** Audit one theme's `colors` object against the colour map. */
export function auditThemeColors(colors: Record<string, string>): ThemeColorAudit {
  const keys = Object.keys(colors).sort();
  const mapped = keys.filter((key) => Object.hasOwn(VSCODE_COLOR_MAP, key));
  const unmapped = keys.filter((key) => !Object.hasOwn(VSCODE_COLOR_MAP, key));
  const missingCore = CORE_THEME_COLOR_KEYS.filter((key) => !Object.hasOwn(colors, key));
  return {
    mapped,
    unmapped,
    missingCore,
    coverage: keys.length === 0 ? 1 : mapped.length / keys.length,
  };
}
