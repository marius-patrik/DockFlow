/**
 * The one Settings app — canonical definition (issue #1859).
 *
 * Appearance and the Layout editor are not separate apps: there is a
 * single registered panel (`settings`, user-visible name Preferences)
 * and everything that used to live in the Appearance panel or the
 * Layout editor tab is a section or view inside it. This module is
 * the one definition those surfaces derive from:
 *
 * - Form sections come from the `settings.yaml` schema
 *   (`settings-schema.ts`); every section renders in this one app,
 *   grouped by intent (`settings-intent-group.ts`). The Layout and
 *   Appearance sections are named here only so legacy entry points
 *   and grouping can point at them — they are not a partition.
 * - Non-form views are enumerated once in `SETTINGS_APP_VIEWS`;
 *   the navigation, omnibar suggestions, toolbar View menu and
 *   deep-link validation all derive from that list. A view added
 *   here appears everywhere; a hand-maintained parallel list is a
 *   second definition and a defect.
 * - Legacy panel ids (`appearance`, `layout`) map to a view (and
 *   section) of this app so saved layouts, pins, start-panel values
 *   and deep links restore into the one app instead of a dead panel.
 */

export const SETTINGS_APP_PANEL_ID = 'settings';

/** Schema sections that carry the appearance/layout settings. They
 *  render inside the one Settings app like every other section. */
export const APPEARANCE_SECTION_IDS = ['layout', 'appearance'] as const;

export type SettingsViewGroup = 'Customise' | 'Advanced';

export interface SettingsViewDefinition {
  id: string;
  /** Navigation / menu label. */
  label: string;
  group: SettingsViewGroup;
  /** Only the host owner sees this view (host access admin). */
  ownerOnly?: boolean;
}

/**
 * Every non-form view of the Settings app, in navigation order.
 * `form` is the schema-driven section form and is always present;
 * it is listed first so deep links and menus validate against the
 * same enumeration.
 */
export const SETTINGS_APP_VIEWS: readonly SettingsViewDefinition[] = [
  { id: 'form', label: 'Settings', group: 'Customise' },
  { id: 'profiles', label: 'Profiles & themes', group: 'Customise' },
  { id: 'theme', label: 'Theme', group: 'Customise' },
  { id: 'pinned', label: 'Pinned panels', group: 'Customise' },
  { id: 'layout-editor', label: 'Layout editor', group: 'Customise' },
  { id: 'window-rules', label: 'Window rules', group: 'Customise' },
  { id: 'keybindings', label: 'Keybindings', group: 'Customise' },
  { id: 'context-menu', label: 'Context menu', group: 'Customise' },
  { id: 'workspaces', label: 'Workspaces', group: 'Advanced' },
  { id: 'host-access', label: 'Host access', group: 'Advanced', ownerOnly: true },
  { id: 'account', label: 'Account', group: 'Advanced' },
  { id: 'remote-servers', label: 'Remote servers', group: 'Advanced' },
  { id: 'language-servers', label: 'Language servers', group: 'Advanced' },
  { id: 'plugins', label: 'Plugins', group: 'Advanced' },
  { id: 'history', label: 'History', group: 'Advanced' },
  { id: 'json', label: 'JSON values', group: 'Advanced' },
] as const;

export type SettingsViewId = (typeof SETTINGS_APP_VIEWS)[number]['id'];

const VIEW_BY_ID = new Map(SETTINGS_APP_VIEWS.map((view) => [view.id, view]));

export function settingsView(id: string): SettingsViewDefinition | undefined {
  return VIEW_BY_ID.get(id);
}

export function isSettingsViewId(id: string): boolean {
  return VIEW_BY_ID.has(id);
}

/** Deep-linked view if it exists in the one app, else the form. */
export function initialSettingsView(pending: string | null): string {
  return pending && isSettingsViewId(pending) ? pending : 'form';
}

/** Where a legacy panel id lands inside the one Settings app. */
export interface LegacySettingsPanelTarget {
  panelId: typeof SETTINGS_APP_PANEL_ID;
  view: string;
  sectionId?: string;
}

const LEGACY_SETTINGS_PANELS: Record<string, LegacySettingsPanelTarget> = {
  // The Appearance panel opened on its Appearance section.
  appearance: { panelId: SETTINGS_APP_PANEL_ID, view: 'form', sectionId: 'appearance' },
  // The Layout editor tab is the shell-layout editor view.
  layout: { panelId: SETTINGS_APP_PANEL_ID, view: 'layout-editor' },
};

export function legacySettingsPanelTarget(panelId: string): LegacySettingsPanelTarget | undefined {
  return LEGACY_SETTINGS_PANELS[panelId];
}

export function isLegacySettingsPanelId(panelId: string): boolean {
  return panelId in LEGACY_SETTINGS_PANELS;
}
