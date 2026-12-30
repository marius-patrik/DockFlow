import type { ComponentType } from 'react';

/**
 * Host registry for the Appearance plugin (row 64, issue #319): the
 * Appearance panel renders the shared settings editor (owned by the
 * Preferences plugin, row 63) with surface='appearance'; plugins
 * never import each other, so the client registers the editor
 * component here before the panel loads. The theme editor views and
 * theme-var functions live in this plugin and import @dockflow/lib
 * directly.
 */
export interface AppearanceHost {
  SettingsEditor: ComponentType<{ surface: 'appearance' }>;
}
