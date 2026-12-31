/**
 * VS Code bundled themes as selectable colour profiles (parity §17):
 * each of the six bundled themes from `vscode-theme-catalogue.ts`
 * ships a core colour set — the shell-painting workbench keys every
 * theme must define — as data, convertible to the same
 * `appearance.theme` + `appearance.themeVars` settings shape an
 * imported VS Code theme profile produces (`vscodeThemeProfile`), so
 * a bundled theme is selectable through the general profile system
 * with no per-theme special case. Dark/Light Modern values match the
 * VS Code resource-pack profile vars; the full per-theme workbench
 * and token colour sets remain.
 *
 * Fail-closed with named issues: a profile set missing a bundled
 * theme, carrying an unmapped colour key or a non-hex value, or
 * whose editor surface contradicts its dark/light mode is reported,
 * never silently accepted; an unknown selection id is refused by
 * name, never replaced with a guess.
 */

import {
  auditThemeColors,
  VSCODE_BUNDLED_THEMES,
  type VscodeThemeType,
} from '@dockflow/plugin-code/functions/vscode-theme-catalogue';
import { VSCODE_COLOR_MAP } from './vscode-color-map';

export interface BundledThemeProfile {
  /** VS Code theme id, as in `workbench.colorTheme`. */
  vscodeId: string;
  label: string;
  type: VscodeThemeType;
  /** Dockflow colour mode the profile activates. */
  mode: 'dark' | 'light';
  /** Profile id in the general profile system. */
  slug: string;
  /** Core workbench colour keys → hex, every key in VSCODE_COLOR_MAP. */
  colors: Record<string, string>;
}

const profile = (
  vscodeId: string,
  label: string,
  type: VscodeThemeType,
  colors: Record<string, string>,
): BundledThemeProfile => ({
  vscodeId,
  label,
  type,
  mode: type === 'light' || type === 'hc-light' ? 'light' : 'dark',
  slug: `vscode-${vscodeId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}`,
  colors,
});

/** The six bundled themes' core colour sets, in VS Code picker order. */
export const BUNDLED_THEME_PROFILES: BundledThemeProfile[] = [
  profile('Default Dark Modern', 'Dark Modern', 'dark', {
    'editor.background': '#1f1f1f',
    'editor.foreground': '#d4d4d4',
    'activityBar.background': '#181818',
    'activityBar.foreground': '#ffffff',
    'sideBar.background': '#181818',
    'sideBar.foreground': '#cccccc',
    'statusBar.background': '#181818',
    'statusBar.foreground': '#cccccc',
    'titleBar.activeBackground': '#181818',
    'titleBar.activeForeground': '#cccccc',
    'tab.activeBackground': '#1f1f1f',
    'tab.inactiveBackground': '#181818',
    'panel.background': '#1f1f1f',
    'terminal.background': '#181818',
    'terminal.foreground': '#cccccc',
    'list.activeSelectionBackground': '#04395e',
    'list.activeSelectionForeground': '#ffffff',
    'input.background': '#313131',
    'button.background': '#0078d4',
    'button.foreground': '#ffffff',
    focusBorder: '#0078d4',
  }),
  profile('Default Dark+', 'Dark+', 'dark', {
    'editor.background': '#1e1e1e',
    'editor.foreground': '#d4d4d4',
    'activityBar.background': '#333333',
    'activityBar.foreground': '#ffffff',
    'sideBar.background': '#252526',
    'sideBar.foreground': '#cccccc',
    'statusBar.background': '#007acc',
    'statusBar.foreground': '#ffffff',
    'titleBar.activeBackground': '#3c3c3c',
    'titleBar.activeForeground': '#cccccc',
    'tab.activeBackground': '#1e1e1e',
    'tab.inactiveBackground': '#2d2d2d',
    'panel.background': '#1e1e1e',
    'terminal.background': '#1e1e1e',
    'terminal.foreground': '#cccccc',
    'list.activeSelectionBackground': '#094771',
    'list.activeSelectionForeground': '#ffffff',
    'input.background': '#3c3c3c',
    'button.background': '#0e639c',
    'button.foreground': '#ffffff',
    focusBorder: '#007fd4',
  }),
  profile('Default Light Modern', 'Light Modern', 'light', {
    'editor.background': '#ffffff',
    'editor.foreground': '#000000',
    'activityBar.background': '#f8f8f8',
    'activityBar.foreground': '#3b3b3b',
    'sideBar.background': '#f8f8f8',
    'sideBar.foreground': '#3b3b3b',
    'statusBar.background': '#f8f8f8',
    'statusBar.foreground': '#3b3b3b',
    'titleBar.activeBackground': '#f8f8f8',
    'titleBar.activeForeground': '#3b3b3b',
    'tab.activeBackground': '#ffffff',
    'tab.inactiveBackground': '#f8f8f8',
    'panel.background': '#ffffff',
    'terminal.background': '#ffffff',
    'terminal.foreground': '#3b3b3b',
    'list.activeSelectionBackground': '#e8e8e8',
    'list.activeSelectionForeground': '#000000',
    'input.background': '#ffffff',
    'button.background': '#005fb8',
    'button.foreground': '#ffffff',
    focusBorder: '#0090f1',
  }),
  profile('Default Light+', 'Light+', 'light', {
    'editor.background': '#ffffff',
    'editor.foreground': '#000000',
    'activityBar.background': '#2c2c2c',
    'activityBar.foreground': '#ffffff',
    'sideBar.background': '#f3f3f3',
    'sideBar.foreground': '#616161',
    'statusBar.background': '#007acc',
    'statusBar.foreground': '#ffffff',
    'titleBar.activeBackground': '#dddddd',
    'titleBar.activeForeground': '#333333',
    'tab.activeBackground': '#ffffff',
    'tab.inactiveBackground': '#ececec',
    'panel.background': '#ffffff',
    'terminal.background': '#ffffff',
    'terminal.foreground': '#333333',
    'list.activeSelectionBackground': '#0060c0',
    'list.activeSelectionForeground': '#ffffff',
    'input.background': '#ffffff',
    'button.background': '#007acc',
    'button.foreground': '#ffffff',
    focusBorder: '#0090f1',
  }),
  profile('Default High Contrast', 'Dark High Contrast', 'hc-dark', {
    'editor.background': '#000000',
    'editor.foreground': '#ffffff',
    'activityBar.background': '#000000',
    'activityBar.foreground': '#ffffff',
    'sideBar.background': '#000000',
    'sideBar.foreground': '#ffffff',
    'statusBar.background': '#000000',
    'statusBar.foreground': '#ffffff',
    'titleBar.activeBackground': '#000000',
    'titleBar.activeForeground': '#ffffff',
    'tab.activeBackground': '#000000',
    'tab.inactiveBackground': '#000000',
    'panel.background': '#000000',
    'terminal.background': '#000000',
    'terminal.foreground': '#ffffff',
    'list.activeSelectionBackground': '#000000',
    'list.activeSelectionForeground': '#ffffff',
    'input.background': '#000000',
    'button.background': '#000000',
    'button.foreground': '#ffffff',
    focusBorder: '#f38518',
    contrastBorder: '#6fc3df',
  }),
  profile('Default High Contrast Light', 'Light High Contrast', 'hc-light', {
    'editor.background': '#ffffff',
    'editor.foreground': '#292929',
    'activityBar.background': '#ffffff',
    'activityBar.foreground': '#292929',
    'sideBar.background': '#ffffff',
    'sideBar.foreground': '#292929',
    'statusBar.background': '#ffffff',
    'statusBar.foreground': '#292929',
    'titleBar.activeBackground': '#ffffff',
    'titleBar.activeForeground': '#292929',
    'tab.activeBackground': '#ffffff',
    'tab.inactiveBackground': '#ffffff',
    'panel.background': '#ffffff',
    'terminal.background': '#ffffff',
    'terminal.foreground': '#292929',
    'list.activeSelectionBackground': '#ffffff',
    'list.activeSelectionForeground': '#292929',
    'input.background': '#ffffff',
    'button.background': '#0f4a85',
    'button.foreground': '#ffffff',
    focusBorder: '#0f4a85',
    contrastBorder: '#0f4a85',
  }),
];

const HEX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** Relative luminance (WCAG) of a hex colour, or null when not hex. */
export function hexLuminance(value: string): number | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(value.trim())?.[1];
  if (!hex) return null;
  const channel = (offset: number) => {
    const srgb = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

export interface BundledProfileIssue {
  code:
    | 'missing-bundled-theme'
    | 'unknown-theme'
    | 'duplicate-slug'
    | 'missing-core-key'
    | 'unmapped-key'
    | 'invalid-hex'
    | 'mode-mismatch'
    | 'editor-luminance-mismatch';
  message: string;
  vscodeId?: string | undefined;
}

/** Validate a bundled-profile set against the catalogue and colour map. */
export function validateBundledThemeProfiles(
  profiles: BundledThemeProfile[],
): BundledProfileIssue[] {
  const issues: BundledProfileIssue[] = [];
  const catalogue = new Map(VSCODE_BUNDLED_THEMES.map((entry) => [entry.id, entry]));
  const seen = new Set<string>();
  const slugs = new Set<string>();
  for (const entry of profiles) {
    seen.add(entry.vscodeId);
    if (slugs.has(entry.slug)) {
      issues.push({
        code: 'duplicate-slug',
        message: `Duplicate bundled profile slug: ${entry.slug}`,
        vscodeId: entry.vscodeId,
      });
    }
    slugs.add(entry.slug);
    const known = catalogue.get(entry.vscodeId);
    if (!known) {
      issues.push({
        code: 'unknown-theme',
        message: `Profile is not a bundled VS Code theme: ${entry.vscodeId}`,
        vscodeId: entry.vscodeId,
      });
      continue;
    }
    const expectedMode = known.type === 'light' || known.type === 'hc-light' ? 'light' : 'dark';
    if (entry.type !== known.type || entry.mode !== expectedMode) {
      issues.push({
        code: 'mode-mismatch',
        message:
          `${entry.vscodeId} is ${known.type}/${expectedMode} in the catalogue, ` +
          `profile says ${entry.type}/${entry.mode}`,
        vscodeId: entry.vscodeId,
      });
    }
    const audit = auditThemeColors(entry.colors);
    for (const key of audit.missingCore) {
      issues.push({
        code: 'missing-core-key',
        message: `${entry.vscodeId} does not define core colour key ${key}`,
        vscodeId: entry.vscodeId,
      });
    }
    for (const key of audit.unmapped) {
      issues.push({
        code: 'unmapped-key',
        message: `${entry.vscodeId} colour key ${key} has no Dockflow var`,
        vscodeId: entry.vscodeId,
      });
    }
    for (const [key, value] of Object.entries(entry.colors)) {
      if (!HEX.test(value.trim())) {
        issues.push({
          code: 'invalid-hex',
          message: `${entry.vscodeId} colour key ${key} is not a hex colour: ${value}`,
          vscodeId: entry.vscodeId,
        });
      }
    }
    const luminance = hexLuminance(entry.colors['editor.background'] ?? '');
    if (luminance !== null && (expectedMode === 'dark') !== luminance < 0.5) {
      issues.push({
        code: 'editor-luminance-mismatch',
        message:
          `${entry.vscodeId} editor.background luminance ${luminance.toFixed(3)} ` +
          `contradicts its ${expectedMode} mode`,
        vscodeId: entry.vscodeId,
      });
    }
  }
  for (const bundled of VSCODE_BUNDLED_THEMES) {
    if (!seen.has(bundled.id)) {
      issues.push({
        code: 'missing-bundled-theme',
        message: `Bundled theme has no selectable profile: ${bundled.label} (${bundled.id})`,
        vscodeId: bundled.id,
      });
    }
  }
  return issues;
}

export interface ProfileThemeVars {
  vars: Record<string, string>;
  /** Colour keys with no Dockflow var — named, never dropped silently. */
  unmapped: string[];
  /** Keys whose value is not a hex colour — refused, never injected. */
  invalid: string[];
}

/** Map a profile's colour keys to Dockflow theme vars. */
export function bundledProfileThemeVars(entry: BundledThemeProfile): ProfileThemeVars {
  const vars: Record<string, string> = {};
  const unmapped: string[] = [];
  const invalid: string[] = [];
  for (const [key, value] of Object.entries(entry.colors)) {
    const varName = VSCODE_COLOR_MAP[key];
    if (!varName) unmapped.push(key);
    else if (!HEX.test(value.trim())) invalid.push(key);
    else vars[varName] = value.trim().toLowerCase();
  }
  return { vars, unmapped: unmapped.sort(), invalid: invalid.sort() };
}

/**
 * Settings a colour-layer profile applies when selected — the same
 * shape `vscodeThemeProfile` produces for an imported theme.
 */
export function bundledProfileSettings(entry: BundledThemeProfile): {
  'appearance.theme': 'dark' | 'light';
  'appearance.themeVars': { dark: Record<string, string>; light: Record<string, string> };
} {
  const { vars } = bundledProfileThemeVars(entry);
  return {
    'appearance.theme': entry.mode,
    'appearance.themeVars':
      entry.mode === 'light' ? { dark: {}, light: vars } : { dark: vars, light: {} },
  };
}

/** Find a bundled profile by VS Code id, label or slug; null when unknown. */
export function selectBundledThemeProfile(idOrLabel: string): BundledThemeProfile | null {
  const wanted = idOrLabel.trim().toLowerCase();
  return (
    BUNDLED_THEME_PROFILES.find(
      (entry) =>
        entry.vscodeId.toLowerCase() === wanted ||
        entry.label.toLowerCase() === wanted ||
        entry.slug === wanted,
    ) ?? null
  );
}

export type BundledSelection =
  | {
      profile: BundledThemeProfile;
      source: 'selected' | 'preferred-dark' | 'preferred-light' | 'default';
      issue: null;
    }
  | { profile: null; source: null; issue: string };

/**
 * Resolve which bundled profile is active: an explicit selection
 * wins; otherwise the preferred dark/light theme for the OS scheme
 * (`workbench.preferredDarkColorTheme` / `…Light…`); otherwise the
 * catalogue default. An unknown id at any step is refused by name.
 */
export function resolveBundledThemeSelection(options: {
  selected?: string | undefined;
  preferredDark?: string | undefined;
  preferredLight?: string | undefined;
  osScheme?: 'dark' | 'light' | undefined;
}): BundledSelection {
  const steps: [string | undefined, 'selected' | 'preferred-dark' | 'preferred-light'][] = [
    [options.selected, 'selected'],
    [
      options.osScheme === 'light' ? options.preferredLight : options.preferredDark,
      options.osScheme === 'light' ? 'preferred-light' : 'preferred-dark',
    ],
  ];
  for (const [id, source] of steps) {
    if (!id) continue;
    const found = selectBundledThemeProfile(id);
    if (!found)
      return { profile: null, source: null, issue: `Unknown bundled VS Code theme: ${id}` };
    return { profile: found, source, issue: null };
  }
  const fallback = BUNDLED_THEME_PROFILES.find(
    (entry) => entry.vscodeId === VSCODE_BUNDLED_THEMES.find((theme) => theme.isDefault)?.id,
  );
  if (!fallback)
    return { profile: null, source: null, issue: 'Bundled catalogue has no default theme' };
  return { profile: fallback, source: 'default', issue: null };
}
