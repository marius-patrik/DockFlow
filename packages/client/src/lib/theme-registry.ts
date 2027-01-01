/**
 * Theme variable registry + presets: editor metadata (labels, groups,
 * defaults) consumed by the ThemeEditor and drift scripts only. Split
 * from theme.ts so the shell chunk carries apply/parse logic without
 * the variable catalogue (perf budget).
 */
import type { ThemeVariable } from '@/lib/theme';

import { color } from './theme-registry/color';
import { length } from './theme-registry/length';
import { THEME_VARIABLES_PART as part01 } from './theme-registry/part-01';
import { THEME_VARIABLES_PART as part02 } from './theme-registry/part-02';
import { THEME_VARIABLES_PART as part03 } from './theme-registry/part-03';
import { THEME_VARIABLES_PART as part04 } from './theme-registry/part-04';
import { THEME_VARIABLES_PART as part05 } from './theme-registry/part-05';
import { THEME_VARIABLES_PART as part06 } from './theme-registry/part-06';

export const THEME_VARIABLES: ThemeVariable[] = [
  ...part01,
  ...part02,
  ...part03,
  ...part04,
  ...part05,
  ...part06,
];

export const THEME_GROUPS: string[] = [...new Set(THEME_VARIABLES.map((v) => v.group))];

export interface ThemePreset {
  id: string;
  label: string;
  mode: 'dark' | 'light';
  vars: Record<string, string>;
}

const preset = (
  id: string,
  label: string,
  mode: 'dark' | 'light',
  vars: Record<string, string>,
): ThemePreset => ({
  id,
  label,
  mode,
  vars: Object.fromEntries(Object.entries(vars).map(([k, v]) => [`--${k}`, v])),
});

export const THEME_PRESETS: ThemePreset[] = [
  preset('default-dark', 'Default dark', 'dark', {}),
  preset('default-light', 'Default light', 'light', {}),
  preset('midnight', 'Midnight', 'dark', {
    background: 'oklch(0.13 0.03 265)',
    foreground: 'oklch(0.93 0.02 260)',
    card: 'oklch(0.17 0.035 265)',
    popover: 'oklch(0.17 0.035 265)',
    primary: 'oklch(0.72 0.16 265)',
    'primary-foreground': 'oklch(0.15 0.03 265)',
    secondary: 'oklch(0.22 0.04 265)',
    muted: 'oklch(0.22 0.04 265)',
    'muted-foreground': 'oklch(0.7 0.03 260)',
    accent: 'oklch(0.25 0.05 265)',
    border: 'oklch(0.85 0.05 265 / 14%)',
    input: 'oklch(0.85 0.05 265 / 18%)',
    ring: 'oklch(0.72 0.16 265)',
    sidebar: 'oklch(0.155 0.035 265)',
    'sidebar-accent': 'oklch(0.23 0.05 265)',
    'sidebar-primary': 'oklch(0.72 0.16 265)',
    'editor-background': '#10131f',
    'terminal-background': '#0b0e18',
    'mermaid-primary': '#1b2138',
    'mermaid-primary-border': '#7c8cf8',
  }),
  preset('forest', 'Forest', 'dark', {
    background: 'oklch(0.15 0.025 155)',
    foreground: 'oklch(0.94 0.02 140)',
    card: 'oklch(0.19 0.03 155)',
    popover: 'oklch(0.19 0.03 155)',
    primary: 'oklch(0.74 0.15 155)',
    'primary-foreground': 'oklch(0.16 0.03 155)',
    secondary: 'oklch(0.23 0.035 155)',
    muted: 'oklch(0.23 0.035 155)',
    'muted-foreground': 'oklch(0.72 0.03 145)',
    accent: 'oklch(0.26 0.04 155)',
    border: 'oklch(0.85 0.05 150 / 13%)',
    ring: 'oklch(0.74 0.15 155)',
    sidebar: 'oklch(0.175 0.03 155)',
    'sidebar-accent': 'oklch(0.24 0.04 155)',
    'sidebar-primary': 'oklch(0.74 0.15 155)',
    'editor-background': '#0f1712',
    'terminal-background': '#0a120d',
    'mermaid-primary': '#16241b',
    'mermaid-primary-border': '#4ade80',
  }),
  preset('rose', 'Rose', 'dark', {
    background: 'oklch(0.15 0.025 10)',
    foreground: 'oklch(0.95 0.015 20)',
    card: 'oklch(0.19 0.03 10)',
    popover: 'oklch(0.19 0.03 10)',
    primary: 'oklch(0.74 0.16 12)',
    'primary-foreground': 'oklch(0.18 0.03 10)',
    secondary: 'oklch(0.23 0.035 10)',
    muted: 'oklch(0.23 0.035 10)',
    'muted-foreground': 'oklch(0.72 0.03 20)',
    accent: 'oklch(0.26 0.04 10)',
    border: 'oklch(0.85 0.05 15 / 13%)',
    ring: 'oklch(0.74 0.16 12)',
    sidebar: 'oklch(0.175 0.03 10)',
    'sidebar-accent': 'oklch(0.24 0.04 10)',
    'sidebar-primary': 'oklch(0.74 0.16 12)',
    'editor-background': '#1a1013',
    'terminal-background': '#140b0e',
    'mermaid-primary': '#2a161c',
    'mermaid-primary-border': '#fb7185',
  }),
  preset('mono', 'Mono', 'dark', {
    background: 'oklch(0.1 0 0)',
    foreground: 'oklch(0.96 0 0)',
    card: 'oklch(0.14 0 0)',
    popover: 'oklch(0.14 0 0)',
    primary: 'oklch(0.96 0 0)',
    'primary-foreground': 'oklch(0.1 0 0)',
    secondary: 'oklch(0.2 0 0)',
    muted: 'oklch(0.2 0 0)',
    accent: 'oklch(0.24 0 0)',
    border: 'oklch(1 0 0 / 16%)',
    ring: 'oklch(0.96 0 0)',
    sidebar: 'oklch(0.12 0 0)',
    'sidebar-accent': 'oklch(0.22 0 0)',
    'sidebar-primary': 'oklch(0.96 0 0)',
    radius: '0rem',
    'editor-background': '#0a0a0a',
    'terminal-background': '#000000',
    'mermaid-primary': '#171717',
    'mermaid-primary-border': '#a3a3a3',
  }),
  preset('paper', 'Paper light', 'light', {
    background: 'oklch(0.97 0.012 85)',
    foreground: 'oklch(0.22 0.02 60)',
    card: 'oklch(0.99 0.008 85)',
    popover: 'oklch(0.99 0.008 85)',
    primary: 'oklch(0.45 0.11 55)',
    'primary-foreground': 'oklch(0.98 0.01 85)',
    secondary: 'oklch(0.93 0.02 85)',
    muted: 'oklch(0.93 0.02 85)',
    'muted-foreground': 'oklch(0.48 0.02 70)',
    accent: 'oklch(0.92 0.025 85)',
    border: 'oklch(0.85 0.025 80)',
    input: 'oklch(0.85 0.025 80)',
    ring: 'oklch(0.45 0.11 55)',
    sidebar: 'oklch(0.95 0.015 85)',
    'sidebar-accent': 'oklch(0.91 0.025 85)',
    'sidebar-primary': 'oklch(0.45 0.11 55)',
    'editor-background': '#faf6ee',
    'terminal-background': '#faf6ee',
    'mermaid-primary': '#f3ead8',
    'mermaid-primary-border': '#b07d4f',
  }),
];

/**
 * Entries recovered from land-batch union-merge fusion: this tail sat
 * after THEME_PRESETS with fragmented entries (missing length()/color()
 * openers and trailing args, restored from the setup/icon-token
 * branches) and no longer parsed. Values aligned to the live
 * index.css defaults (theme-drift gate, 2026-12-28), so they override
 * same-name entries in THEME_VARIABLES and append the rest. The
 * surface-specific icon-size entries in the same tail were dropped:
 * they were deliberately deleted by the three-icon-token collapse
 * (.dev/tests/unit/icon-size-tokens.test.ts). Fold back
 * into THEME_VARIABLES when touching them; never union-merge this file.
 */
const RECOVERED_THEME_VARIABLES: ThemeVariable[] = [
  // Setup checklist (flat list) + dialog (.agents/requirements/setup-panel-redesign.md).
  length('Setup', 'setup-width', 'List width', '36rem', 16, 48, 1, 'rem'),
  length('Setup', 'setup-radius', 'Surface corner radius', 'var(--radius-xl)', 0, 2, 0.125, 'rem'),
  length('Setup', 'setup-padding', 'Surface padding', '0px', 0, 3, 0.125, 'rem'),
  length('Setup', 'setup-gap', 'Section gap', '1.25rem', 0, 2, 0.125, 'rem'),
  color('Setup', 'setup-background', 'Surface background', 'transparent', 'transparent'),
  color('Setup', 'setup-border', 'Surface border', 'transparent', 'transparent'),
  {
    group: 'Setup',
    name: '--setup-shadow',
    label: 'Surface shadow',
    type: 'text',
    dark: 'none',
    light: 'none',
  },
  length('Setup', 'setup-title-size', 'Title font size', '1.375rem', 0.75, 1.5, 0.0625, 'rem'),
  length('Setup', 'setup-label-size', 'Step label font size', '1.125rem', 0.75, 1.5, 0.0625, 'rem'),
  length('Setup', 'setup-hint-size', 'Step hint font size', '1rem', 0.75, 1.5, 0.0625, 'rem'),
  length('Setup', 'setup-row-padding-x', 'Step row padding X', '0.875rem', 0, 2, 0.125, 'rem'),
  length('Setup', 'setup-row-padding-y', 'Step row padding Y', '1rem', 0, 2, 0.125, 'rem'),
  length('Setup', 'setup-chip-size', 'Step icon slot size', '2.25rem', 1, 3, 0.125, 'rem'),
  color('Setup', 'setup-chip-background', 'Step icon background', 'var(--muted)', 'var(--muted)'),
  color(
    'Setup',
    'setup-chip-done-background',
    'Done icon background',
    'var(--primary)',
    'var(--primary)',
  ),
  color(
    'Setup',
    'setup-chip-done-foreground',
    'Done icon foreground',
    'var(--primary-foreground)',
    'var(--primary-foreground)',
  ),
  length('Shape', 'icon-size', 'Icon size', '1rem', 0.75, 1.5, 0.0625, 'rem'),
  length(
    'Shape',
    'icon-size-sm',
    'Icon size SM',
    'calc(var(--icon-size) * 0.875)',
    0.5,
    1.25,
    0.0625,
    'rem',
  ),
  length(
    'Shape',
    'icon-size-lg',
    'Icon size LG',
    'calc(var(--icon-size) * 1.25)',
    0.75,
    2,
    0.0625,
    'rem',
  ),
];
for (const recovered of RECOVERED_THEME_VARIABLES) {
  const existing = THEME_VARIABLES.findIndex((v) => v.name === recovered.name);
  if (existing >= 0) THEME_VARIABLES[existing] = recovered;
  else THEME_VARIABLES.push(recovered);
  if (!THEME_GROUPS.includes(recovered.group)) THEME_GROUPS.push(recovered.group);
}
