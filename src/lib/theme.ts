/**
 * Parametric theming: every styling element in the shell comes from a CSS
 * custom property registered here. `src/index.css` carries the dark/light
 * defaults; user overrides (per mode) persist in settings as
 * `appearance.themeVars` and are applied as inline vars on <html>, so
 * Tailwind utilities, shadcn components, Dockview, Monaco, xterm and
 * Mermaid all follow the same variables.
 */

import { normalizeCssColor } from '@/lib/color/normalize-css-color';

export type ThemeVarType = 'color' | 'length' | 'number' | 'font' | 'shadow' | 'text';

export interface ThemeVariable {
  /** CSS custom property name, e.g. --background */
  name: string;
  label: string;
  group: string;
  type: ThemeVarType;
  dark: string;
  light: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
}

const color = (
  group: string,
  name: string,
  label: string,
  dark: string,
  light: string,
): ThemeVariable => ({ group, name: `--${name}`, label, type: 'color', dark, light });

const length = (
  group: string,
  name: string,
  label: string,
  value: string,
  min: number,
  max: number,
  step = 1,
  unit = 'px',
): ThemeVariable => ({
  group,
  name: `--${name}`,
  label,
  type: 'length',
  dark: value,
  light: value,
  min,
  max,
  step,
  unit,
});

const num = (
  group: string,
  name: string,
  label: string,
  value: string,
  min: number,
  max: number,
  step = 0.025,
): ThemeVariable => ({
  group,
  name: `--${name}`,
  label,
  type: 'number',
  dark: value,
  light: value,
  min,
  max,
  step,
});

export const THEME_VARIABLES: ThemeVariable[] = [
  // --- Core surfaces -------------------------------------------------------
  color('Core', 'background', 'Background', 'oklch(0.145 0 0)', 'oklch(1 0 0)'),
  color('Core', 'foreground', 'Foreground', 'oklch(0.985 0 0)', 'oklch(0.145 0 0)'),
  color('Core', 'card', 'Card', 'oklch(0.205 0 0)', 'oklch(1 0 0)'),
  color('Core', 'card-foreground', 'Card foreground', 'oklch(0.985 0 0)', 'oklch(0.145 0 0)'),
  color('Core', 'popover', 'Popover', 'oklch(0.205 0 0)', 'oklch(1 0 0)'),
  color('Core', 'popover-foreground', 'Popover foreground', 'oklch(0.985 0 0)', 'oklch(0.145 0 0)'),
  color('Core', 'primary', 'Primary', 'oklch(0.922 0 0)', 'oklch(0.205 0 0)'),
  color('Core', 'primary-foreground', 'Primary foreground', 'oklch(0.205 0 0)', 'oklch(0.985 0 0)'),
  color('Core', 'secondary', 'Secondary', 'oklch(0.269 0 0)', 'oklch(0.97 0 0)'),
  color(
    'Core',
    'secondary-foreground',
    'Secondary foreground',
    'oklch(0.985 0 0)',
    'oklch(0.205 0 0)',
  ),
  color('Core', 'muted', 'Muted', 'oklch(0.269 0 0)', 'oklch(0.97 0 0)'),
  color('Core', 'muted-foreground', 'Muted foreground', 'oklch(0.708 0 0)', 'oklch(0.556 0 0)'),
  color('Core', 'accent', 'Accent / hover', 'oklch(0.269 0 0)', 'oklch(0.97 0 0)'),
  color('Core', 'accent-foreground', 'Accent foreground', 'oklch(0.985 0 0)', 'oklch(0.205 0 0)'),
  color(
    'Core',
    'destructive',
    'Destructive',
    'oklch(0.704 0.191 22.216)',
    'oklch(0.577 0.245 27.325)',
  ),
  color(
    'Core',
    'destructive-foreground',
    'Destructive foreground',
    'oklch(0.985 0 0)',
    'oklch(0.985 0 0)',
  ),
  color('Core', 'success', 'Success', 'oklch(0.72 0.17 155)', 'oklch(0.6 0.17 155)'),
  color('Core', 'warning', 'Warning', 'oklch(0.8 0.16 85)', 'oklch(0.68 0.16 75)'),
  color('Core', 'info', 'Info', 'oklch(0.72 0.14 240)', 'oklch(0.58 0.16 250)'),
  color('Core', 'border', 'Border', 'oklch(1 0 0 / 10%)', 'oklch(0.922 0 0)'),
  color('Core', 'input', 'Input border', 'oklch(1 0 0 / 15%)', 'oklch(0.922 0 0)'),
  color('Core', 'ring', 'Focus ring', 'oklch(0.556 0 0)', 'oklch(0.6 0 0)'),
  color('Core', 'overlay', 'Modal overlay', 'oklch(0 0 0 / 45%)', 'oklch(0 0 0 / 25%)'),
  color(
    'Core',
    'selection',
    'Text selection',
    'oklch(0.55 0.14 275 / 45%)',
    'oklch(0.75 0.12 275 / 40%)',
  ),
  color('Core', 'scrollbar-thumb', 'Scrollbar thumb', 'oklch(1 0 0 / 18%)', 'oklch(0 0 0 / 22%)'),
  color('Core', 'scrollbar-track', 'Scrollbar track', 'transparent', 'transparent'),

  // --- Sidebar / shell bars -------------------------------------------------
  color('Shell', 'sidebar', 'Sidebar', 'oklch(0.205 0 0)', 'oklch(0.985 0 0)'),
  color(
    'Shell',
    'sidebar-foreground',
    'Sidebar foreground',
    'oklch(0.985 0 0)',
    'oklch(0.145 0 0)',
  ),
  color(
    'Shell',
    'sidebar-primary',
    'Sidebar primary',
    'oklch(0.488 0.243 264.376)',
    'oklch(0.205 0 0)',
  ),
  color(
    'Shell',
    'sidebar-primary-foreground',
    'Sidebar primary fg',
    'oklch(0.985 0 0)',
    'oklch(0.985 0 0)',
  ),
  color('Shell', 'sidebar-accent', 'Sidebar hover/active', 'oklch(0.269 0 0)', 'oklch(0.97 0 0)'),
  color(
    'Shell',
    'sidebar-accent-foreground',
    'Sidebar hover fg',
    'oklch(0.985 0 0)',
    'oklch(0.205 0 0)',
  ),
  color('Shell', 'sidebar-border', 'Sidebar border', 'oklch(1 0 0 / 10%)', 'oklch(0.922 0 0)'),
  color('Shell', 'sidebar-ring', 'Sidebar ring', 'oklch(0.556 0 0)', 'oklch(0.708 0 0)'),
  // Unified chrome: sidebar, titlebar and status bar share ONE surface.
  color('Shell', 'shell-background', 'Shell background', 'var(--sidebar)', 'var(--sidebar)'),
  color(
    'Shell',
    'shell-foreground',
    'Shell foreground',
    'var(--sidebar-foreground)',
    'var(--sidebar-foreground)',
  ),
  color(
    'Shell',
    'shell-accent',
    'Shell hover/active',
    'var(--sidebar-accent)',
    'var(--sidebar-accent)',
  ),
  color(
    'Shell',
    'shell-accent-foreground',
    'Shell hover fg',
    'var(--sidebar-accent-foreground)',
    'var(--sidebar-accent-foreground)',
  ),
  color(
    'Shell',
    'main-background',
    'Main area background',
    'var(--background)',
    'var(--background)',
  ),
  color(
    'Shell',
    'main-foreground',
    'Main area foreground',
    'var(--foreground)',
    'var(--foreground)',
  ),
  color('Shell', 'main-border', 'Main area border', 'var(--border)', 'var(--border)'),
  length('Shell', 'main-radius', 'Main area corner radius', '0.75rem', 0, 2, 0.125, 'rem'),
  length('Shell', 'main-inset', 'Main area inset', '4px', 0, 24, 2, 'px'),
  length('Shell', 'floating-radius', 'Floating window radius', '0.75rem', 0, 2, 0.125, 'rem'),
  color(
    'Shell',
    'titlebar-background',
    'Titlebar background',
    'var(--shell-background)',
    'var(--shell-background)',
  ),
  color(
    'Shell',
    'titlebar-foreground',
    'Titlebar foreground',
    'var(--shell-foreground)',
    'var(--shell-foreground)',
  ),
  color(
    'Shell',
    'statusbar-background',
    'Status bar background',
    'var(--shell-background)',
    'var(--shell-background)',
  ),
  color(
    'Shell',
    'statusbar-foreground',
    'Status bar foreground',
    'var(--shell-foreground)',
    'var(--shell-foreground)',
  ),
  length('Shell', 'titlebar-height', 'Titlebar height', '2.5rem', 2, 4, 0.125, 'rem'),
  length('Shell', 'statusbar-height', 'Status bar height', '2rem', 1.5, 3.5, 0.125, 'rem'),
  length('Shell', 'sidebar-width-icon', 'Collapsed sidebar width', '3rem', 2.5, 4.5, 0.25, 'rem'),
  color('Shell', 'titlebar-border', 'Titlebar border', 'transparent', 'transparent'),
  color('Shell', 'statusbar-border', 'Status bar border', 'transparent', 'transparent'),
  length('Shell', 'sidebar-border-width', 'Sidebar border width', '0px', 0, 4, 1),
  length('Shell', 'chrome-titlebar-height', 'Titlebar bar height', '28px', 18, 64, 1),
  length('Shell', 'chrome-statusbar-height', 'Status bar height', '28px', 16, 64, 1),
  length('Shell', 'titlebar-element-height', 'Titlebar element height', '24px', 16, 48, 1),
  length('Shell', 'statusbar-element-height', 'Status bar element height', '24px', 14, 48, 1),
  // Activity bar (pinned placement)
  color(
    'Activity bar',
    'activitybar-background',
    'Activity bar background',
    'var(--shell-background)',
    'var(--shell-background)',
  ),
  color(
    'Activity bar',
    'activitybar-foreground',
    'Activity bar foreground',
    'var(--shell-foreground)',
    'var(--shell-foreground)',
  ),
  color(
    'Activity bar',
    'activitybar-inactive-foreground',
    'Activity bar inactive fg',
    'var(--shell-foreground)',
    'var(--shell-foreground)',
  ),
  color(
    'Activity bar',
    'activitybar-active-border',
    'Activity bar active border',
    'transparent',
    'transparent',
  ),
  color(
    'Activity bar',
    'activitybar-badge-background',
    'Activity badge background',
    'var(--primary)',
    'var(--primary)',
  ),
  color(
    'Activity bar',
    'activitybar-badge-foreground',
    'Activity badge foreground',
    'var(--primary-foreground)',
    'var(--primary-foreground)',
  ),
  color('Activity bar', 'activitybar-border', 'Activity bar border', 'transparent', 'transparent'),
  length('Activity bar', 'activitybar-border-width', 'Activity bar border width', '0px', 0, 4, 1),
  length('Activity bar', 'activitybar-width', 'Activity bar width', '44px', 32, 96, 1),
  length('Activity bar', 'activitybar-button-size', 'Activity button size', '40px', 24, 96, 1),
  length('Activity bar', 'activitybar-icon-size', 'Activity icon size', '20px', 12, 48, 1),
  length('Activity bar', 'activitybar-gap', 'Activity icon gap', '4px', 0, 24, 1),
  length('Activity bar', 'activitybar-padding-top', 'Activity top padding', '4px', 0, 48, 1),
  length('Activity bar', 'activitybar-padding-bottom', 'Activity bottom padding', '4px', 0, 48, 1),
  color(
    'Shell',
    'panel-toolbar-background',
    'Panel toolbar background',
    'var(--main-background, var(--shell-background))',
    'var(--main-background, var(--shell-background))',
  ),
  color(
    'Shell',
    'panel-toolbar-foreground',
    'Panel toolbar foreground',
    'var(--main-foreground, var(--shell-foreground))',
    'var(--main-foreground, var(--shell-foreground))',
  ),
  color('Shell', 'panel-toolbar-border', 'Panel toolbar border', 'var(--border)', 'var(--border)'),
  length('Shell', 'panel-toolbar-height', 'Panel toolbar height', '28px', 18, 64, 1),
  length('Shell', 'panel-toolbar-padding', 'Panel toolbar padding', '4px', 0, 24, 1),
  length('Activity bar', 'activitybar-button-radius', 'Activity button radius', '0px', 0, 24, 1),
  color(
    'Activity bar',
    'activitybar-hover-background',
    'Activity button hover background',
    'transparent',
    'transparent',
  ),
  color(
    'Activity bar',
    'activitybar-active-background',
    'Activity button active background',
    'transparent',
    'transparent',
  ),
  length('Shell', 'sidebar-header-height', 'Sidebar title height', '24px', 18, 56, 1),
  length('Shell', 'sidebar-header-font-size', 'Sidebar title font size', '12px', 9, 18, 1),
  // Registered by the customisation audit: profiles/CSS already consumed
  // these vars, but unregistered vars are invisible in the theme editor.
  {
    group: 'Shell',
    name: '--sidebar-header-font-weight',
    label: 'Sidebar title font weight',
    type: 'number',
    dark: '500',
    light: '500',
    min: 100,
    max: 900,
    step: 100,
  },
  {
    group: 'Shell',
    name: '--sidebar-header-transform',
    label: 'Sidebar title text transform',
    type: 'text',
    dark: 'none',
    light: 'none',
  },
  {
    group: 'Shell',
    name: '--sidebar-header-letter-spacing',
    label: 'Sidebar title letter spacing',
    type: 'text',
    dark: 'normal',
    light: 'normal',
  },
  {
    group: 'Shell',
    name: '--sidebar-header-icon-display',
    label: 'Sidebar title icon display',
    type: 'text',
    dark: 'inline-block',
    light: 'inline-block',
  },
  {
    group: 'Shell',
    name: '--titlebar-align',
    label: 'Titlebar element alignment',
    type: 'text',
    dark: 'flex-end',
    light: 'flex-end',
  },
  {
    group: 'Shell',
    name: '--statusbar-align',
    label: 'Status bar element alignment',
    type: 'text',
    dark: 'flex-start',
    light: 'flex-start',
  },
  length(
    'Activity bar',
    'activitybar-horizontal-height',
    'Horizontal activity bar height',
    '35px',
    24,
    96,
    1,
  ),
  length(
    'Activity bar',
    'activitybar-horizontal-icon-size',
    'Horizontal activity icon size',
    '20px',
    12,
    48,
    1,
  ),
  // Floating dock (pinned placement): painted surface only; behaviour
  // is general.pinnedDock* settings. Defaults chain into the palette.
  // Panel sidebars (shared PanelSidebar component): resize-handle paint.
  length('Panel sidebar', 'panel-sidebar-handle-width', 'Resize handle width', '6px', 2, 16, 1),
  color(
    'Panel sidebar',
    'panel-sidebar-handle-background',
    'Resize handle',
    'transparent',
    'transparent',
  ),
  color(
    'Panel sidebar',
    'panel-sidebar-handle-hover-background',
    'Resize handle hover',
    'var(--ring)',
    'var(--ring)',
  ),
  color('Dock', 'dock-background', 'Dock background', 'var(--popover)', 'var(--popover)'),
  color(
    'Dock',
    'dock-foreground',
    'Dock foreground',
    'var(--popover-foreground)',
    'var(--popover-foreground)',
  ),
  color('Dock', 'dock-border', 'Dock border', 'var(--border)', 'var(--border)'),
  length('Dock', 'dock-border-width', 'Dock border width', '1px', 0, 4, 1),
  length('Dock', 'dock-radius', 'Dock corner radius', '1rem', 0, 2, 0.125, 'rem'),
  length('Dock', 'dock-padding', 'Dock padding', '4px', 0, 32, 1),
  length('Dock', 'dock-gap', 'Dock icon gap', '4px', 0, 32, 1),
  length('Dock', 'dock-blur', 'Dock backdrop blur', '12px', 0, 64, 1),
  {
    group: 'Dock',
    name: '--dock-shadow',
    label: 'Dock shadow',
    type: 'text',
    dark: 'var(--shadow-lg)',
    light: 'var(--shadow-lg)',
  },
  length('Dock', 'dock-button-radius', 'Dock button radius', '0.5rem', 0, 2, 0.125, 'rem'),
  color(
    'Dock',
    'dock-button-hover-background',
    'Dock button hover',
    'var(--accent)',
    'var(--accent)',
  ),
  color(
    'Dock',
    'dock-indicator-background',
    'Dock running indicator',
    'var(--primary)',
    'var(--primary)',
  ),
  length('Dock', 'dock-indicator-size', 'Dock indicator size', '4px', 0, 12, 1),
  color('Dock', 'dock-separator', 'Dock separator', 'var(--border)', 'var(--border)'),
  {
    group: 'Tabs',
    name: '--tab-pill-height',
    label: 'Tab pill height',
    type: 'text',
    dark: 'var(--chrome-element-height)',
    light: 'var(--chrome-element-height)',
  },
  {
    group: 'Tabs',
    name: '--tab-spacing',
    label: 'Tab inline spacing',
    type: 'text',
    dark: 'calc(var(--shell-spacing) * 1.5)',
    light: 'calc(var(--shell-spacing) * 1.5)',
  },
  length('Shell', 'statusbar-font-size', 'Status bar font size', '12px', 9, 18, 1),
  length('Shell', 'omnibar-radius', 'Omnibar radius', '999px', 0, 999, 1),
  color(
    'Shell',
    'omnibar-background',
    'Omnibar background',
    'var(--background)',
    'var(--background)',
  ),
  color('Shell', 'omnibar-border', 'Omnibar border', 'var(--border)', 'var(--border)'),
  // Omnibar/palette geometry (§Q): defaults reproduce stock widths
  // (header w-96, statusbar w-72, palette sm:max-w-sm, list max-h-72).
  length(
    'Omnibar',
    'omnibar-width-header',
    'Omnibar width (titlebar)',
    '24rem',
    12,
    60,
    0.5,
    'rem',
  ),
  length(
    'Omnibar',
    'omnibar-width-statusbar',
    'Omnibar width (status bar)',
    '18rem',
    10,
    48,
    0.5,
    'rem',
  ),
  {
    group: 'Omnibar',
    name: '--omnibar-min-width',
    label: 'Omnibar minimum width',
    type: 'text',
    dark: '0px',
    light: '0px',
  },
  {
    group: 'Omnibar',
    name: '--omnibar-max-width',
    label: 'Omnibar maximum width',
    type: 'text',
    dark: '100%',
    light: '100%',
  },
  length('Omnibar', 'palette-width', 'Palette width', '24rem', 16, 64, 0.5, 'rem'),
  length(
    'Omnibar',
    'palette-list-max-height',
    'Palette list max height',
    '18rem',
    8,
    48,
    0.5,
    'rem',
  ),
  {
    group: 'Omnibar',
    name: '--palette-row-min-height',
    label: 'Palette row minimum height',
    type: 'text',
    dark: '0px',
    light: '0px',
  },
  {
    group: 'Omnibar',
    name: '--palette-row-padding-x',
    label: 'Palette row padding X',
    type: 'text',
    dark: '0.5rem',
    light: '0.5rem',
  },
  {
    group: 'Omnibar',
    name: '--palette-row-padding-y',
    label: 'Palette row padding Y',
    type: 'text',
    dark: 'var(--density-list-pad-y)',
    light: 'var(--density-list-pad-y)',
  },
  {
    group: 'Omnibar',
    name: '--palette-radius',
    label: 'Palette radius',
    type: 'text',
    dark: 'var(--dialog-radius, 0.75rem)',
    light: 'var(--dialog-radius, 0.75rem)',
  },
  {
    group: 'Omnibar',
    name: '--palette-shadow',
    label: 'Palette shadow',
    type: 'text',
    dark: 'var(--dialog-shadow, 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1))',
    light:
      'var(--dialog-shadow, 0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1))',
  },
  {
    group: 'Omnibar',
    name: '--palette-group-header-padding-x',
    label: 'Palette group header padding X',
    type: 'text',
    dark: '0.5rem',
    light: '0.5rem',
  },
  {
    group: 'Omnibar',
    name: '--palette-group-header-padding-y',
    label: 'Palette group header padding Y',
    type: 'text',
    dark: '0.375rem',
    light: '0.375rem',
  },
  length(
    'Omnibar',
    'palette-group-header-font-size',
    'Palette group header font size',
    '0.75rem',
    0.625,
    1.25,
    0.0625,
    'rem',
  ),
  color(
    'Omnibar',
    'palette-group-header-color',
    'Palette group header colour',
    'var(--muted-foreground)',
    'var(--muted-foreground)',
  ),
  {
    group: 'Omnibar',
    name: '--palette-group-header-font-weight',
    label: 'Palette group header weight',
    type: 'text',
    dark: '500',
    light: '500',
  },
  {
    group: 'Omnibar',
    name: '--palette-group-header-text-transform',
    label: 'Palette group header transform',
    type: 'text',
    dark: 'none',
    light: 'none',
  },
  color(
    'Omnibar',
    'palette-shortcut-color',
    'Palette shortcut colour',
    'var(--muted-foreground)',
    'var(--muted-foreground)',
  ),
  length(
    'Omnibar',
    'palette-shortcut-font-size',
    'Palette shortcut font size',
    '0.75rem',
    0.625,
    1.25,
    0.0625,
    'rem',
  ),
  color(
    'Omnibar',
    'palette-shortcut-background',
    'Palette shortcut background',
    'transparent',
    'transparent',
  ),
  {
    group: 'Omnibar',
    name: '--palette-shortcut-radius',
    label: 'Palette shortcut radius',
    type: 'text',
    dark: '0.25rem',
    light: '0.25rem',
  },
  {
    group: 'Omnibar',
    name: '--palette-shortcut-padding-x',
    label: 'Palette shortcut padding X',
    type: 'text',
    dark: '0px',
    light: '0px',
  },
  length('Omnibar', 'search-icon-size', 'Search icon size', '1rem', 0.625, 1.5, 0.0625, 'rem'),
  length(
    'Omnibar',
    'search-clear-size',
    'Search clear button size',
    '1.25rem',
    0.75,
    2,
    0.0625,
    'rem',
  ),
  // Window controls: one parameter set; macos/windows are presets
  // (index.css bundles + profile colour layers pinning these vars).
  color(
    'Window controls',
    'window-control-close',
    'Close disc / hover',
    'var(--destructive)',
    'var(--destructive)',
  ),
  color(
    'Window controls',
    'window-control-minimize',
    'Minimise disc',
    'var(--warning)',
    'var(--warning)',
  ),
  color(
    'Window controls',
    'window-control-maximize',
    'Maximise disc',
    'var(--success)',
    'var(--success)',
  ),
  color(
    'Window controls',
    'window-control-foreground',
    'Glyph (legacy alias)',
    'var(--foreground)',
    'var(--foreground)',
  ),
  color(
    'Window controls',
    'window-control-disabled',
    'Disabled disc',
    'var(--muted)',
    'var(--muted)',
  ),
  color(
    'Window controls',
    'window-control-hover-background',
    'Hover (legacy alias)',
    'var(--shell-accent)',
    'var(--shell-accent)',
  ),
  length('Window controls', 'window-control-size', 'Disc size (legacy alias)', '12px', 8, 24, 1),
  length('Window controls', 'window-control-gap', 'Disc gap', '8px', 0, 24, 1),
  length('Window controls', 'window-control-cluster-gap', 'Cluster gap', '0px', 0, 24, 1),
  {
    group: 'Window controls',
    name: '--window-control-cluster-align-self',
    label: 'Cluster alignment',
    type: 'text',
    dark: 'center',
    light: 'center',
  },
  {
    group: 'Window controls',
    name: '--window-control-button-width',
    label: 'Button width',
    type: 'text',
    dark: 'var(--chrome-element-height)',
    light: 'var(--chrome-element-height)',
  },
  {
    group: 'Window controls',
    name: '--window-control-button-height',
    label: 'Button height',
    type: 'text',
    dark: 'var(--chrome-element-height)',
    light: 'var(--chrome-element-height)',
  },
  length('Window controls', 'window-control-button-radius', 'Button radius', '999px', 0, 999, 1),
  color(
    'Window controls',
    'window-control-button-background',
    'Button background',
    'transparent',
    'transparent',
  ),
  color(
    'Window controls',
    'window-control-button-hover-background',
    'Button hover background',
    'transparent',
    'transparent',
  ),
  color(
    'Window controls',
    'window-control-close-hover-background',
    'Close hover background',
    'transparent',
    'transparent',
  ),
  color(
    'Window controls',
    'window-control-minimize-hover-background',
    'Minimise hover background',
    'var(--window-control-button-hover-background)',
    'var(--window-control-button-hover-background)',
  ),
  color(
    'Window controls',
    'window-control-maximize-hover-background',
    'Maximise hover background',
    'var(--window-control-button-hover-background)',
    'var(--window-control-button-hover-background)',
  ),
  color(
    'Window controls',
    'window-control-close-hover-foreground',
    'Close hover glyph',
    'var(--window-control-foreground)',
    'var(--window-control-foreground)',
  ),
  {
    group: 'Window controls',
    name: '--window-control-button-margin-inline',
    label: 'Button inline margin',
    type: 'text',
    dark: 'calc((var(--window-control-disc-size) + var(--window-control-gap) - var(--window-control-button-width)) / 2)',
    light:
      'calc((var(--window-control-disc-size) + var(--window-control-gap) - var(--window-control-button-width)) / 2)',
  },
  length('Window controls', 'window-control-disc-size', 'Disc size', '12px', 0, 48, 1),
  length('Window controls', 'window-control-disc-radius', 'Disc radius', '999px', 0, 999, 1),
  {
    group: 'Window controls',
    name: '--window-control-disc-hover-filter',
    label: 'Disc hover filter',
    type: 'text',
    dark: 'brightness(1.1)',
    light: 'brightness(1.1)',
  },
  color(
    'Window controls',
    'window-control-glyph-foreground',
    'Glyph colour',
    'var(--window-control-foreground)',
    'var(--window-control-foreground)',
  ),
  {
    group: 'Window controls',
    name: '--window-control-glyph-size',
    label: 'Glyph size',
    type: 'text',
    dark: 'calc(var(--window-control-disc-size) * 0.65)',
    light: 'calc(var(--window-control-disc-size) * 0.65)',
  },
  {
    group: 'Window controls',
    name: '--window-control-maximize-glyph-size',
    label: 'Maximise glyph size',
    type: 'text',
    dark: 'var(--window-control-glyph-size)',
    light: 'var(--window-control-glyph-size)',
  },
  {
    group: 'Window controls',
    name: '--window-control-glyph-opacity',
    label: 'Glyph opacity',
    type: 'number',
    dark: '0',
    light: '0',
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    group: 'Window controls',
    name: '--window-control-glyph-hover-opacity',
    label: 'Glyph hover opacity',
    type: 'number',
    dark: '1',
    light: '1',
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    group: 'Window controls',
    name: '--window-control-glyph-stroke-width',
    label: 'Glyph stroke width',
    type: 'number',
    dark: '2.5',
    light: '2.5',
    min: 0.5,
    max: 4,
    step: 0.25,
  },
  {
    group: 'Window controls',
    name: '--window-control-disabled-opacity',
    label: 'Disabled disc opacity',
    type: 'number',
    dark: '0.6',
    light: '0.6',
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    group: 'Window controls',
    name: '--window-control-disabled-button-opacity',
    label: 'Disabled button opacity',
    type: 'number',
    dark: '1',
    light: '1',
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    group: 'Window controls',
    name: '--window-control-order-close',
    label: 'Order: close',
    type: 'number',
    dark: '1',
    light: '1',
    min: 1,
    max: 3,
    step: 1,
  },
  {
    group: 'Window controls',
    name: '--window-control-order-minimize',
    label: 'Order: minimise',
    type: 'number',
    dark: '2',
    light: '2',
    min: 1,
    max: 3,
    step: 1,
  },
  {
    group: 'Window controls',
    name: '--window-control-order-maximize',
    label: 'Order: maximise',
    type: 'number',
    dark: '3',
    light: '3',
    min: 1,
    max: 3,
    step: 1,
  },

  // --- Tabs / Dockview ------------------------------------------------------
  color('Tabs', 'tab-background', 'Tab background', 'var(--muted)', 'var(--muted)'),
  color(
    'Tabs',
    'tab-foreground',
    'Tab foreground',
    'var(--muted-foreground)',
    'var(--muted-foreground)',
  ),
  color(
    'Tabs',
    'tab-active-background',
    'Active tab background',
    'var(--background)',
    'var(--background)',
  ),
  color(
    'Tabs',
    'tab-active-foreground',
    'Active tab foreground',
    'var(--foreground)',
    'var(--foreground)',
  ),
  color('Tabs', 'tab-hover-background', 'Tab hover background', 'var(--accent)', 'var(--accent)'),
  color('Tabs', 'tab-border', 'Tab border', 'var(--border)', 'var(--border)'),
  color('Tabs', 'tab-dirty-indicator', 'Dirty indicator', 'var(--warning)', 'var(--warning)'),
  color(
    'Tabs',
    'tab-pill-background',
    'Pill tab background',
    'var(--secondary)',
    'var(--secondary)',
  ),
  color(
    'Tabs',
    'tab-pill-foreground',
    'Pill tab foreground',
    'var(--secondary-foreground)',
    'var(--secondary-foreground)',
  ),
  color(
    'Tabs',
    'tab-pill-active-background',
    'Active pill tab background',
    'var(--primary)',
    'var(--primary)',
  ),
  color(
    'Tabs',
    'tab-pill-active-foreground',
    'Active pill tab foreground',
    'var(--primary-foreground)',
    'var(--primary-foreground)',
  ),
  color('Tabs', 'tab-pill-border', 'Pill tab border', 'var(--border)', 'var(--border)'),
  color(
    'Tabs',
    'tab-pill-active-border',
    'Active pill tab border',
    'var(--primary)',
    'var(--primary)',
  ),
  {
    group: 'Tabs',
    name: '--tab-radius',
    label: 'Tab radius',
    type: 'text',
    dark: 'var(--radius)',
    light: 'var(--radius)',
  },
  color(
    'Tabs',
    'group-control-foreground',
    'Group controls fg',
    'var(--muted-foreground)',
    'var(--muted-foreground)',
  ),
  color(
    'Tabs',
    'group-control-hover-background',
    'Group controls hover bg',
    'var(--accent)',
    'var(--accent)',
  ),
  color(
    'Tabs',
    'group-control-hover-foreground',
    'Group controls hover fg',
    'var(--foreground)',
    'var(--foreground)',
  ),
  color(
    'Tabs',
    'group-control-active-background',
    'Group controls active bg',
    'var(--secondary)',
    'var(--secondary)',
  ),
  color(
    'Tabs',
    'group-control-close-hover-background',
    'Close hover bg',
    'var(--destructive)',
    'var(--destructive)',
  ),
  color(
    'Tabs',
    'group-control-close-hover-foreground',
    'Close hover fg',
    'var(--destructive-foreground)',
    'var(--destructive-foreground)',
  ),
  length('Tabs', 'tabbar-height', 'Tab bar height', '2.25rem', 1.75, 3.5, 0.125, 'rem'),
  length('Tabs', 'tabbar-control-size', 'Group control size', '1.75rem', 1.5, 2.5, 0.125, 'rem'),
  length(
    'Tabs',
    'tabbar-control-icon-size',
    'Group control icon size',
    '1rem',
    0.875,
    1.5,
    0.0625,
    'rem',
  ),
  length('Tabs', 'tabbar-control-gap', 'Group control gap', '0.25rem', 0, 0.75, 0.0625, 'rem'),
  length('Tabs', 'tabbar-control-radius', 'Group control radius', '0.375rem', 0, 1, 0.0625, 'rem'),
  color('Tabs', 'tab-active-border-top', 'Active tab top border', 'transparent', 'transparent'),
  length('Tabs', 'tab-active-border-top-width', 'Active tab top border width', '0px', 0, 4, 1),
  length('Tabs', 'tab-min-width', 'Tab minimum width', '0px', 0, 320, 4),
  {
    group: 'Tabs',
    name: '--tab-max-width',
    label: 'Tab maximum width',
    type: 'text',
    dark: 'none',
    light: 'none',
  },
  length('Tabs', 'tab-separator-width', 'Tab separator width', '1px', 0, 4, 1),
  color(
    'Tabs',
    'tab-separator-color',
    'Tab separator colour',
    'var(--tab-border)',
    'var(--tab-border)',
  ),
  color(
    'Tabs',
    'tab-group-header-background',
    'Group header background',
    'var(--tab-background)',
    'var(--tab-background)',
  ),
  color(
    'Tabs',
    'tab-group-header-foreground',
    'Group header foreground',
    'var(--tab-foreground)',
    'var(--tab-foreground)',
  ),
  color(
    'Tabs',
    'tab-group-header-border',
    'Group header border',
    'var(--tab-border)',
    'var(--tab-border)',
  ),
  length('Tabs', 'tab-group-header-border-width', 'Group header border width', '0px', 0, 4, 1),
  // Status bar items: padding/gap default to the shell spacing token
  // multiples already in use, so stock geometry is unchanged.
  {
    group: 'Shell',
    name: '--statusbar-item-padding-x',
    label: 'Status item padding X',
    type: 'text',
    dark: 'calc(var(--shell-spacing) * 1.5)',
    light: 'calc(var(--shell-spacing) * 1.5)',
  },
  {
    group: 'Shell',
    name: '--statusbar-item-gap',
    label: 'Status item gap',
    type: 'text',
    dark: 'var(--shell-spacing)',
    light: 'var(--shell-spacing)',
  },
  color(
    'Shell',
    'statusbar-item-hover-background',
    'Status item hover background',
    'var(--accent)',
    'var(--accent)',
  ),
  color(
    'Shell',
    'statusbar-item-active-background',
    'Status item active background',
    'var(--secondary)',
    'var(--secondary)',
  ),
  color(
    'Shell',
    'statusbar-remote-background',
    'Remote segment background',
    'var(--primary)',
    'var(--primary)',
  ),
  color(
    'Shell',
    'statusbar-remote-foreground',
    'Remote segment foreground',
    'var(--primary-foreground)',
    'var(--primary-foreground)',
  ),
  color(
    'Shell',
    'statusbar-attention-background',
    'Attention segment background',
    'var(--warning)',
    'var(--warning)',
  ),
  color(
    'Shell',
    'statusbar-attention-foreground',
    'Attention segment foreground',
    'var(--warning-foreground, var(--foreground))',
    'var(--warning-foreground, var(--foreground))',
  ),

  // --- Highlight (appearance.highlightStyle) --------------------------------
  // Active/selected indication across the shell. Defaults are var() chains
  // (index.css carries the same defaults), so the accent colour — which
  // derives --primary — and any --primary preset drive the highlight
  // until one of these is explicitly overridden here. There is no
  // --highlight-radius: border/glow follow each surface's own radius, so
  // activating an item never changes its geometry.
  color('Highlight', 'highlight-color', 'Highlight colour', 'var(--primary)', 'var(--primary)'),
  color(
    'Highlight',
    'highlight-fill',
    'Highlight fill',
    'color-mix(in oklch, var(--highlight-color) 26%, transparent)',
    'color-mix(in oklch, var(--highlight-color) 20%, transparent)',
  ),
  color(
    'Highlight',
    'highlight-foreground',
    'Highlight foreground',
    'var(--foreground)',
    'var(--foreground)',
  ),
  // Text on a solid highlight surface (pill/filled active tab): contrast
  // ink derived from the highlight colour's lightness, like the accent
  // foreground derivation in accentDerivedVars below.
  color(
    'Highlight',
    'highlight-solid-foreground',
    'Highlight solid foreground',
    'oklch(from var(--highlight-color) clamp(0.12, calc((0.68 - l) * 100), 0.98) 0 0)',
    'oklch(from var(--highlight-color) clamp(0.12, calc((0.68 - l) * 100), 0.98) 0 0)',
  ),
  length('Highlight', 'highlight-width', 'Highlight line/border width', '2px', 1, 6, 0.5),
  length('Highlight', 'highlight-glow-blur', 'Highlight glow blur', '12px', 0, 32, 1),

  // --- Charts ---------------------------------------------------------------
  color('Charts', 'chart-1', 'Chart 1', 'oklch(0.488 0.243 264.376)', 'oklch(0.646 0.222 41.116)'),
  color('Charts', 'chart-2', 'Chart 2', 'oklch(0.696 0.17 162.48)', 'oklch(0.6 0.118 184.704)'),
  color('Charts', 'chart-3', 'Chart 3', 'oklch(0.769 0.188 70.08)', 'oklch(0.398 0.07 227.392)'),
  color('Charts', 'chart-4', 'Chart 4', 'oklch(0.627 0.265 303.9)', 'oklch(0.828 0.189 84.429)'),
  color('Charts', 'chart-5', 'Chart 5', 'oklch(0.645 0.246 16.439)', 'oklch(0.769 0.188 70.08)'),

  // --- Diff -----------------------------------------------------------------
  color('Diff', 'diff-text-color', 'Diff text', 'var(--foreground)', 'var(--foreground)'),
  color(
    'Diff',
    'diff-selection-background-color',
    'Diff selection',
    'oklch(0.45 0.08 250)',
    'oklch(0.85 0.06 250)',
  ),
  color(
    'Diff',
    'diff-gutter-insert-background-color',
    'Diff gutter insert',
    'oklch(0.32 0.07 150)',
    'oklch(0.9 0.06 150)',
  ),
  color(
    'Diff',
    'diff-gutter-delete-background-color',
    'Diff gutter delete',
    'oklch(0.32 0.08 20)',
    'oklch(0.9 0.05 20)',
  ),
  color(
    'Diff',
    'diff-code-insert-background-color',
    'Diff code insert',
    'oklch(0.27 0.05 150)',
    'oklch(0.95 0.04 150)',
  ),
  color(
    'Diff',
    'diff-code-delete-background-color',
    'Diff code delete',
    'oklch(0.27 0.05 20)',
    'oklch(0.95 0.03 20)',
  ),
  color(
    'Diff',
    'diff-code-insert-edit-background-color',
    'Diff word insert',
    'oklch(0.42 0.1 150)',
    'oklch(0.85 0.09 150)',
  ),
  color(
    'Diff',
    'diff-code-delete-edit-background-color',
    'Diff word delete',
    'oklch(0.42 0.11 20)',
    'oklch(0.85 0.07 20)',
  ),

  // --- Editor (Monaco) -------------------------------------------------------
  // Defaults are var() chains into the shell palette, so Monaco follows
  // the theme stack / profile / accent automatically; overriding one of
  // these pins just that surface. Syntax colours default to the terminal
  // ANSI palette (same reasoning); profiles set them explicitly.
  color(
    'Editor',
    'editor-background',
    'Editor background',
    'var(--background)',
    'var(--background)',
  ),
  color(
    'Editor',
    'editor-foreground',
    'Editor foreground',
    'var(--foreground)',
    'var(--foreground)',
  ),
  color('Editor', 'editor-line-highlight', 'Current line', 'var(--accent)', 'var(--accent)'),
  color('Editor', 'editor-selection', 'Editor selection', 'var(--selection)', 'var(--selection)'),
  color(
    'Editor',
    'editor-cursor',
    'Editor cursor',
    'var(--highlight-color)',
    'var(--highlight-color)',
  ),
  color(
    'Editor',
    'editor-line-number',
    'Line numbers',
    'var(--muted-foreground)',
    'var(--muted-foreground)',
  ),
  color(
    'Editor',
    'editor-line-number-active',
    'Active line number',
    'var(--foreground)',
    'var(--foreground)',
  ),
  color('Editor', 'editor-indent-guide', 'Indent guides', 'var(--border)', 'var(--border)'),
  color('Editor', 'editor-widget-background', 'Editor widgets', 'var(--popover)', 'var(--popover)'),
  color(
    'Editor',
    'editor-widget-foreground',
    'Editor widget foreground',
    'var(--popover-foreground)',
    'var(--popover-foreground)',
  ),
  color('Editor', 'editor-widget-border', 'Editor widget border', 'var(--border)', 'var(--border)'),
  color(
    'Editor',
    'editor-keyword',
    'Syntax keyword',
    'var(--terminal-magenta)',
    'var(--terminal-magenta)',
  ),
  color(
    'Editor',
    'editor-keyword-control',
    'Syntax control keyword',
    'var(--editor-keyword)',
    'var(--editor-keyword)',
  ),
  color(
    'Editor',
    'editor-string',
    'Syntax string',
    'var(--terminal-green)',
    'var(--terminal-green)',
  ),
  color(
    'Editor',
    'editor-number',
    'Syntax number',
    'var(--terminal-yellow)',
    'var(--terminal-yellow)',
  ),
  color(
    'Editor',
    'editor-comment',
    'Syntax comment',
    'var(--muted-foreground)',
    'var(--muted-foreground)',
  ),
  color('Editor', 'editor-type', 'Syntax type', 'var(--terminal-cyan)', 'var(--terminal-cyan)'),
  color(
    'Editor',
    'editor-function',
    'Syntax function',
    'var(--terminal-blue)',
    'var(--terminal-blue)',
  ),
  color(
    'Editor',
    'editor-variable',
    'Syntax variable',
    'var(--editor-foreground)',
    'var(--editor-foreground)',
  ),
  color(
    'Editor',
    'editor-operator',
    'Syntax operator',
    'var(--muted-foreground)',
    'var(--muted-foreground)',
  ),
  color('Editor', 'editor-tag', 'Syntax tag', 'var(--terminal-red)', 'var(--terminal-red)'),
  color(
    'Editor',
    'editor-attribute',
    'Syntax attribute',
    'var(--terminal-yellow)',
    'var(--terminal-yellow)',
  ),

  // --- Terminal (xterm) ------------------------------------------------------
  color('Terminal', 'terminal-background', 'Terminal background', '#0a0a0a', '#ffffff'),
  color('Terminal', 'terminal-foreground', 'Terminal foreground', '#e5e5e5', '#171717'),
  color('Terminal', 'terminal-cursor', 'Terminal cursor', '#e5e5e5', '#171717'),
  color('Terminal', 'terminal-selection', 'Terminal selection', '#ffffff33', '#00000022'),
  color('Terminal', 'terminal-black', 'ANSI black', '#000000', '#000000'),
  color('Terminal', 'terminal-red', 'ANSI red', '#cd3131', '#cd3131'),
  color('Terminal', 'terminal-green', 'ANSI green', '#0dbc79', '#00bc00'),
  color('Terminal', 'terminal-yellow', 'ANSI yellow', '#e5e510', '#949800'),
  color('Terminal', 'terminal-blue', 'ANSI blue', '#2472c8', '#0451a5'),
  color('Terminal', 'terminal-magenta', 'ANSI magenta', '#bc3fbc', '#bc05bc'),
  color('Terminal', 'terminal-cyan', 'ANSI cyan', '#11a8cd', '#0598bc'),
  color('Terminal', 'terminal-white', 'ANSI white', '#e5e5e5', '#555555'),
  color('Terminal', 'terminal-bright-black', 'ANSI bright black', '#666666', '#666666'),
  color('Terminal', 'terminal-bright-red', 'ANSI bright red', '#f14c4c', '#cd3131'),
  color('Terminal', 'terminal-bright-green', 'ANSI bright green', '#23d18b', '#14ce14'),
  color('Terminal', 'terminal-bright-yellow', 'ANSI bright yellow', '#f5f543', '#b5ba00'),
  color('Terminal', 'terminal-bright-blue', 'ANSI bright blue', '#3b8eea', '#0451a5'),
  color('Terminal', 'terminal-bright-magenta', 'ANSI bright magenta', '#d670d6', '#bc05bc'),
  color('Terminal', 'terminal-bright-cyan', 'ANSI bright cyan', '#29b8db', '#0598bc'),
  color('Terminal', 'terminal-bright-white', 'ANSI bright white', '#ffffff', '#a5a5a5'),

  // --- Diagram ---------------------------------------------------------------
  color('Diagram', 'mermaid-background', 'Diagram background', 'transparent', 'transparent'),
  color('Diagram', 'mermaid-primary', 'Node fill', '#1f2020', '#ececff'),
  color('Diagram', 'mermaid-primary-text', 'Node text', '#cccccc', '#333333'),
  color('Diagram', 'mermaid-primary-border', 'Node border', '#9370db', '#9370db'),
  color('Diagram', 'mermaid-line', 'Edge line', '#d3d3d3', '#333333'),
  color('Diagram', 'mermaid-secondary', 'Secondary fill', '#2a2a2a', '#ffffde'),
  color('Diagram', 'mermaid-tertiary', 'Tertiary fill', '#1a1a1a', '#fff5ad'),
  color('Diagram', 'mermaid-note-background', 'Note fill', '#fff5ad', '#fff5ad'),
  color('Diagram', 'mermaid-note-text', 'Note text', '#333333', '#333333'),
  color('Diagram', 'mermaid-error-background', 'Error fill', '#552222', '#ffdddd'),
  color('Diagram', 'mermaid-error-text', 'Error text', '#ffcccc', '#552222'),

  // --- Shape / spacing / type -------------------------------------------------
  length('Shape', 'radius', 'Corner radius', '0.625rem', 0, 1.5, 0.0625, 'rem'),
  length('Shape', 'border-width', 'Border width', '1px', 0, 4, 0.5),
  length('Shape', 'ring-width', 'Focus ring width', '3px', 0, 6, 0.5),
  length('Shape', 'spacing', 'Spacing base', '0.25rem', 0.125, 0.5, 0.03125, 'rem'),
  {
    group: 'Shape',
    name: '--font-sans',
    label: 'UI font family',
    type: 'font',
    dark: 'Inter, ui-sans-system, system-ui, -apple-system, "Segoe UI", sans-serif',
    light: 'Inter, ui-sans-system, system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  {
    group: 'Shape',
    name: '--font-mono',
    label: 'Mono font family',
    type: 'font',
    dark: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    light: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  },
  length('Shape', 'icon-size', 'Icon size', '1rem', 0.75, 1.5, 0.0625, 'rem'),
  length('Shape', 'icon-size-xs', 'Icon size XS', '0.75rem', 0.5, 1.25, 0.0625, 'rem'),
  length('Shape', 'icon-size-sm', 'Icon size SM', '0.875rem', 0.5, 1.25, 0.0625, 'rem'),
  length('Shape', 'icon-size-lg', 'Icon size LG', '1.25rem', 0.75, 2, 0.0625, 'rem'),
  length('Shape', 'icon-size-xl', 'Icon size XL', '1.5rem', 0.75, 2.5, 0.0625, 'rem'),

  // --- Typography -----------------------------------------------------------
  // Type scale / weight / tracking / leading tokens (docs/STYLING-ENGINE.md
  // §E): Tailwind text-*, font-*, tracking-* and leading-* utilities
  // resolve through these vars, so profiles re-type the whole UI as data.
  length('Typography', 'text-xs', 'Text XS', '0.857rem', 0.625, 1.25, 0.0625, 'rem'),
  length('Typography', 'text-sm', 'Text SM', '0.929rem', 0.625, 1.25, 0.0625, 'rem'),
  length('Typography', 'text-base', 'Text base', '1rem', 0.75, 1.5, 0.0625, 'rem'),
  length('Typography', 'text-lg', 'Text LG', '1.143rem', 0.875, 1.75, 0.0625, 'rem'),
  length('Typography', 'text-xl', 'Text XL', '1.429rem', 1, 2.25, 0.0625, 'rem'),
  length('Typography', 'text-2xl', 'Text 2XL', '1.714rem', 1.25, 3, 0.0625, 'rem'),
  length('Typography', 'text-3xl', 'Text 3XL', '2rem', 1.5, 3.5, 0.0625, 'rem'),
  length('Typography', 'text-4xl', 'Text 4XL', '2.286rem', 1.75, 4, 0.0625, 'rem'),
  length('Typography', 'text-display', 'Text display', '2.857rem', 2, 5, 0.0625, 'rem'),
  num('Typography', 'font-weight-normal', 'Weight normal', '400', 100, 900, 50),
  num('Typography', 'font-weight-medium', 'Weight medium', '500', 100, 900, 50),
  num('Typography', 'font-weight-semibold', 'Weight semibold', '600', 100, 900, 50),
  num('Typography', 'font-weight-bold', 'Weight bold', '700', 100, 900, 50),
  length('Typography', 'tracking-tighter', 'Tracking tighter', '-0.05em', -0.1, 0.1, 0.005, 'em'),
  length('Typography', 'tracking-tight', 'Tracking tight', '-0.025em', -0.1, 0.1, 0.005, 'em'),
  length('Typography', 'tracking-normal', 'Tracking normal', '0em', -0.05, 0.1, 0.005, 'em'),
  length('Typography', 'tracking-wide', 'Tracking wide', '0.025em', -0.05, 0.2, 0.005, 'em'),
  length('Typography', 'tracking-wider', 'Tracking wider', '0.05em', -0.05, 0.3, 0.005, 'em'),
  length('Typography', 'tracking-widest', 'Tracking widest', '0.1em', 0, 0.4, 0.005, 'em'),
  length('Typography', 'tracking-header', 'Tracking header', '0.025em', -0.05, 0.3, 0.005, 'em'),
  length('Typography', 'tracking-label', 'Tracking label', '0em', -0.05, 0.2, 0.005, 'em'),
  length('Typography', 'tracking-body', 'Tracking body', '0em', -0.05, 0.1, 0.005, 'em'),
  num('Typography', 'leading-ui', 'Line height UI', '1.4', 1, 2),
  num('Typography', 'leading-prose', 'Line height prose', '1.625', 1.2, 2.2),
  num('Typography', 'leading-code', 'Line height code', '1.5', 1, 2),
  num('Typography', 'leading-list', 'Line height list', '1.45', 1, 2),
  {
    group: 'Typography',
    name: '--font-serif',
    label: 'Serif font family',
    type: 'font',
    dark: 'Georgia, "Times New Roman", serif',
    light: 'Georgia, "Times New Roman", serif',
  },
  {
    group: 'Typography',
    name: '--font-display',
    label: 'Display font family',
    type: 'font',
    dark: 'var(--font-sans)',
    light: 'var(--font-sans)',
  },
  {
    group: 'Shape',
    name: '--shadow-sm',
    label: 'Shadow small',
    type: 'shadow',
    dark: '0 1px 2px oklch(0 0 0 / 30%)',
    light: '0 1px 2px oklch(0 0 0 / 8%)',
  },
  {
    group: 'Shape',
    name: '--shadow-md',
    label: 'Shadow medium',
    type: 'shadow',
    dark: '0 4px 12px oklch(0 0 0 / 40%)',
    light: '0 4px 12px oklch(0 0 0 / 12%)',
  },
  {
    group: 'Shape',
    name: '--shadow-lg',
    label: 'Shadow large',
    type: 'shadow',
    dark: '0 12px 32px oklch(0 0 0 / 50%)',
    light: '0 12px 32px oklch(0 0 0 / 16%)',
  },
  {
    group: 'Shape',
    name: '--overlay-blur',
    label: 'Overlay blur',
    type: 'length',
    dark: '4px',
    light: '4px',
    min: 0,
    max: 24,
    step: 1,
    unit: 'px',
  },
  {
    group: 'Shape',
    name: '--disabled-opacity',
    label: 'Disabled opacity',
    type: 'number',
    dark: '0.5',
    light: '0.5',
    min: 0.1,
    max: 1,
    step: 0.05,
  },

  // --- Material & interaction states ---------------------------------------
  // appearance.material presets (flat/acrylic/mica/vibrancy/liquid-glass)
  // are bundles of these vars in index.css; explicit values win.
  // docs/STYLING-ENGINE.md §D/§I/§K.
  length('Material', 'material-blur', 'Material backdrop blur', '0px', 0, 64),
  num('Material', 'material-saturation', 'Material backdrop saturation', '1', 0, 3, 0.05),
  color('Material', 'material-tint', 'Material tint', 'transparent', 'transparent'),
  num('Material', 'material-noise-opacity', 'Material noise opacity', '0', 0, 0.5, 0.01),
  color(
    'Material',
    'material-edge-highlight',
    'Material edge highlight',
    'transparent',
    'transparent',
  ),
  length('Material', 'tooltip-max-width', 'Tooltip max width', '20rem', 8, 40, 1, 'rem'),
  length('Material', 'scrollbar-width', 'Scrollbar width', '10px', 0, 24),
  length('Material', 'scrollbar-hover-width', 'Scrollbar hover width', '12px', 0, 28),
  length('Material', 'scrollbar-thumb-radius', 'Scrollbar thumb radius', '999px', 0, 999),
  color('Material', 'link-color', 'Link colour', 'var(--primary)', 'var(--primary)'),
  color(
    'Material',
    'link-hover-color',
    'Link hover colour',
    'var(--dockflow-accent-hover)',
    'var(--dockflow-accent-hover)',
  ),
  length('Material', 'link-underline-offset', 'Link underline offset', '2px', 0, 8, 0.5),
  num('Material', 'pressed-scale', 'Pressed scale', '1', 0.9, 1, 0.005),
  num('Material', 'drag-ghost-opacity', 'Drag ghost opacity', '0.6', 0, 1, 0.05),
  color('Material', 'drop-indicator-color', 'Drop indicator colour', 'var(--ring)', 'var(--ring)'),
  length('Material', 'drop-indicator-width', 'Drop indicator width', '2px', 0, 8, 0.5),
  {
    group: 'Typography',
    name: '--font-feature-settings',
    label: 'Font feature settings',
    type: 'text',
    dark: 'normal',
    light: 'normal',
  },
  {
    group: 'Typography',
    name: '--font-sidebar',
    label: 'Sidebar font family',
    type: 'font',
    dark: 'var(--font-sans)',
    light: 'var(--font-sans)',
  },
  {
    group: 'Typography',
    name: '--font-tabs',
    label: 'Tab font family',
    type: 'font',
    dark: 'var(--font-sans)',
    light: 'var(--font-sans)',
  },
  {
    group: 'Typography',
    name: '--font-statusbar',
    label: 'Status bar font family',
    type: 'font',
    dark: 'var(--font-sans)',
    light: 'var(--font-sans)',
  },

  // --- Density ------------------------------------------------------------
  // appearance.density (compact/comfortable/spacious) is a preset bundle
  // in index.css writing these vars; registering them lets profiles and
  // the theme editor express a custom density as data. An explicit
  // theme-var value (inline on <html>) wins over the density preset.
  // Defaults are the comfortable preset.
  {
    group: 'Density',
    name: '--density-pad',
    label: 'Density pad scale',
    type: 'number',
    dark: '1',
    light: '1',
    min: 0.5,
    max: 1.75,
    step: 0.05,
  },
  length('Density', 'density-control-height', 'Control height', '2rem', 1, 4, 0.125, 'rem'),
  length(
    'Density',
    'density-control-height-xs',
    'Control height XS',
    '1.5rem',
    0.75,
    3,
    0.125,
    'rem',
  ),
  length(
    'Density',
    'density-control-height-sm',
    'Control height S',
    '1.75rem',
    0.75,
    3.5,
    0.125,
    'rem',
  ),
  length(
    'Density',
    'density-control-height-lg',
    'Control height L',
    '2.25rem',
    1,
    4.5,
    0.125,
    'rem',
  ),
  length('Density', 'density-row-height', 'Row height', '2rem', 1, 4, 0.125, 'rem'),
  length('Density', 'density-row-height-sm', 'Row height S', '1.75rem', 0.75, 3.5, 0.125, 'rem'),
  length('Density', 'density-row-height-lg', 'Row height L', '3rem', 1.5, 5, 0.125, 'rem'),
  length('Density', 'density-pad-x', 'Control padding X', '0.625rem', 0, 2, 0.0625, 'rem'),
  length('Density', 'density-pad-y', 'Control padding Y', '0.25rem', 0, 1.5, 0.0625, 'rem'),
  length('Density', 'density-gap', 'Control gap', '0.5rem', 0, 2, 0.0625, 'rem'),
  length(
    'Density',
    'density-menu-item-pad-y',
    'Menu item padding Y',
    '0.25rem',
    0,
    1.5,
    0.0625,
    'rem',
  ),
  length(
    'Density',
    'density-menu-item-pad-x',
    'Menu item padding X',
    '0.375rem',
    0,
    2,
    0.0625,
    'rem',
  ),
  length('Density', 'density-list-pad-y', 'List padding Y', '0.375rem', 0, 2, 0.0625, 'rem'),
  length('Density', 'density-item-pad-y', 'Item padding Y', '0.625rem', 0, 2.5, 0.0625, 'rem'),
  length(
    'Density',
    'density-table-cell-pad-y',
    'Table cell padding Y',
    '0.5rem',
    0,
    2,
    0.0625,
    'rem',
  ),
  length(
    'Density',
    'density-table-cell-pad-x',
    'Table cell padding X',
    '0.5rem',
    0,
    2,
    0.0625,
    'rem',
  ),
  length('Density', 'density-table-head-height', 'Table head height', '2.5rem', 1, 5, 0.125, 'rem'),
  length('Density', 'density-sidebar-pad', 'Sidebar padding', '0.5rem', 0, 2, 0.0625, 'rem'),
  length('Density', 'density-card-spacing', 'Card spacing', '1rem', 0, 3, 0.125, 'rem'),
  length('Density', 'density-card-spacing-sm', 'Card spacing S', '0.75rem', 0, 2.5, 0.125, 'rem'),
  length('Density', 'density-check-size', 'Checkbox size', '1rem', 0.5, 2, 0.0625, 'rem'),
  length('Density', 'density-tab-pad-x', 'Tab padding X', '0.5rem', 0, 2, 0.0625, 'rem'),
  length('Density', 'density-tab-gap', 'Tab gap', '0.375rem', 0, 2, 0.0625, 'rem'),
  length('Density', 'density-tab-inset', 'Tab inset', '0.25rem', 0, 1.5, 0.0625, 'rem'),
  length('Density', 'density-tab-close-pad', 'Tab close padding', '0.125rem', 0, 1, 0.0625, 'rem'),

  // --- Motion -------------------------------------------------------------
  // Durations/easings as theme vars; appearance.motion reduced/off and
  // OS reduced-motion collapse durations with !important and always win.
  length('Motion', 'motion-duration-fast', 'Duration fast', '120ms', 0, 1000, 10, 'ms'),
  length('Motion', 'motion-duration-base', 'Duration base', '180ms', 0, 1000, 10, 'ms'),
  length('Motion', 'motion-duration-slow', 'Duration slow', '260ms', 0, 1500, 10, 'ms'),
  length('Motion', 'motion-duration-sidebar', 'Sidebar slide duration', '180ms', 0, 1000, 10, 'ms'),
  length('Motion', 'motion-duration-dock', 'Dock reveal duration', '180ms', 0, 1000, 10, 'ms'),
  {
    group: 'Motion',
    name: '--motion-ease-standard',
    label: 'Easing standard',
    type: 'text',
    dark: 'cubic-bezier(0.4, 0, 0.2, 1)',
    light: 'cubic-bezier(0.4, 0, 0.2, 1)',
  },
  {
    group: 'Motion',
    name: '--motion-ease-emphasized',
    label: 'Easing emphasized',
    type: 'text',
    dark: 'cubic-bezier(0.2, 0, 0, 1)',
    light: 'cubic-bezier(0.2, 0, 0, 1)',
  },
  {
    group: 'Motion',
    name: '--motion-ease-spring',
    label: 'Easing spring',
    type: 'text',
    dark: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    light: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  },
  {
    group: 'Motion',
    name: '--motion-ease-dock',
    label: 'Dock easing',
    type: 'text',
    dark: 'var(--motion-ease-spring)',
    light: 'var(--motion-ease-spring)',
  },
  {
    group: 'Motion',
    name: '--motion-skeleton-duration',
    label: 'Skeleton pulse duration',
    type: 'text',
    dark: '2s',
    light: '2s',
  },

  // --- Chat ---------------------------------------------------------------
  // Chat panel geometry/surfaces as theme vars, so a profile can pin e.g.
  // ChatGPT's 768px column, 28px composer pill and 24px user bubble.
  // Defaults reproduce the previous hardcoded chat look.
  length('Chat', 'chat-column-width', 'Chat column width', '48rem', 24, 80, 1, 'rem'),
  length('Chat', 'chat-font-size', 'Chat message font size', '0.875rem', 0.75, 1.5, 0.0625, 'rem'),
  {
    group: 'Chat',
    name: '--chat-line-height',
    label: 'Chat line height',
    type: 'number',
    dark: '1.625',
    light: '1.625',
    min: 1.2,
    max: 2.2,
    step: 0.025,
  },
  color(
    'Chat',
    'chat-user-bubble-background',
    'User bubble background',
    'color-mix(in oklch, var(--primary) 20%, transparent)',
    'color-mix(in oklch, var(--primary) 10%, transparent)',
  ),
  length('Chat', 'chat-user-bubble-radius', 'User bubble radius', '1rem', 0, 2.5, 0.125, 'rem'),
  length(
    'Chat',
    'chat-user-bubble-padding-x',
    'User bubble padding X',
    '0.875rem',
    0,
    2,
    0.125,
    'rem',
  ),
  length(
    'Chat',
    'chat-user-bubble-padding-y',
    'User bubble padding Y',
    '0.625rem',
    0,
    2,
    0.125,
    'rem',
  ),
  {
    group: 'Chat',
    name: '--chat-user-bubble-max-width',
    label: 'User bubble max width',
    type: 'text',
    dark: '85%',
    light: '85%',
  },
  color(
    'Chat',
    'chat-composer-background',
    'Composer background',
    'var(--background)',
    'var(--background)',
  ),
  color('Chat', 'chat-composer-border', 'Composer border', 'var(--border)', 'var(--border)'),
  length('Chat', 'chat-composer-radius', 'Composer radius', '1rem', 0, 2.5, 0.125, 'rem'),
  {
    group: 'Chat',
    name: '--chat-composer-shadow',
    label: 'Composer shadow',
    type: 'shadow',
    dark: 'none',
    light: 'none',
  },
  length(
    'Chat',
    'chat-composer-font-size',
    'Composer font size',
    '0.875rem',
    0.75,
    1.5,
    0.0625,
    'rem',
  ),
  length('Chat', 'chat-sidebar-width', 'Conversations sidebar width', '240px', 160, 480, 4),
  color(
    'Chat',
    'chat-sidebar-background',
    'Conversations sidebar background',
    'var(--shell-background)',
    'var(--shell-background)',
  ),
  length('Chat', 'chat-sidebar-radius', 'Conversations sidebar radius', '0px', 0, 32, 1),
  {
    group: 'Chat',
    name: '--chat-sidebar-margin',
    label: 'Conversations sidebar margin',
    type: 'text',
    dark: '0px',
    light: '0px',
  },
  color(
    'Chat',
    'chat-panel-background',
    'Chat panel background',
    'var(--main-background)',
    'var(--main-background)',
  ),
  color('Chat', 'chat-main-background', 'Chat main background', 'transparent', 'transparent'),
  length('Chat', 'chat-main-radius', 'Chat main radius', '0px', 0, 32, 1),
  {
    group: 'Chat',
    name: '--chat-main-margin',
    label: 'Chat main margin',
    type: 'text',
    dark: '0px',
    light: '0px',
  },
  length('Chat', 'chat-row-height', 'Conversation row height', '1.75rem', 1.25, 3, 0.125, 'rem'),
  length('Chat', 'chat-row-radius', 'Conversation row radius', '0.375rem', 0, 1.5, 0.125, 'rem'),
  length(
    'Chat',
    'chat-row-font-size',
    'Conversation row font size',
    '0.875rem',
    0.75,
    1.25,
    0.0625,
    'rem',
  ),
];

export const THEME_GROUPS: string[] = [...new Set(THEME_VARIABLES.map((v) => v.group))];

export interface ThemeOverrides {
  preset?: string;
  dark: Record<string, string>;
  light: Record<string, string>;
}

export const EMPTY_THEME_OVERRIDES: ThemeOverrides = { dark: {}, light: {} };

export function parseThemeOverrides(raw: unknown): ThemeOverrides {
  if (!raw || typeof raw !== 'object') return { dark: {}, light: {} };
  const candidate = raw as Partial<ThemeOverrides>;
  const clean = (value: unknown): Record<string, string> => {
    if (!value || typeof value !== 'object') return {};
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).filter(
        ([key, entry]) => key.startsWith('--') && typeof entry === 'string',
      ),
    ) as Record<string, string>;
  };
  return {
    preset: typeof candidate.preset === 'string' ? candidate.preset : undefined,
    dark: clean(candidate.dark),
    light: clean(candidate.light),
  };
}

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
 * light/dark and any surface overrides. Foregrounds use relative-colour
 * lightness thresholding: near-white text on a dark accent, near-black on
 * a light one. --dockflow-accent / -foreground / -hover expose the raw
 * setting for components; prefer --primary in new code so theme presets
 * that override --primary keep control of the look.
 */
export function accentDerivedVars(accent: string, mode: 'dark' | 'light'): Record<string, string> {
  const dark = mode === 'dark';
  const contrastInk = `oklch(from ${accent} clamp(0.12, calc((0.68 - l) * 100), 0.98) 0 0)`;
  return {
    '--dockflow-accent': accent,
    '--dockflow-accent-foreground': contrastInk,
    // --dockflow-accent-hover is defined in index.css from --primary, so a
    // --primary theme override re-derives the hover shade too.
    '--primary': accent,
    '--primary-foreground': contrastInk,
    '--ring': accent,
    '--sidebar-primary': accent,
    '--sidebar-primary-foreground': contrastInk,
    '--sidebar-ring': accent,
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
    value = computedThemeVar(ref[1]);
  }
  return normalizeCssColor(value, fallback);
}
