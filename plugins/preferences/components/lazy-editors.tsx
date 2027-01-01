import { lazy } from 'react';
import { getPreferencesHost } from './preferences-host/get-preferences-host';

/**
 * Heavy sub-views are code-split out of the Settings chunk so opening the
 * panel only loads the form: Monaco (via the shell monaco module, which
 * imports the full monaco-editor) is only needed for the JSON tab, the
 * theme editor mounts ~128 variable rows, and the colour picker pulls
 * react-colorful. Shell/appearance editors reach the panel through the
 * preferences host loaders, so plugin→plugin edges stay zero. Nav
 * hover/focus prefetches them so the click still feels instant.
 */
export const ThemeEditor = lazy(() => getPreferencesHost().loadThemeEditor());
export const LayoutEditorView = lazy(() => getPreferencesHost().loadLayoutEditor());
export const ProfileStackEditor = lazy(() => getPreferencesHost().loadProfileStackEditor());
export const ContextMenuEditor = lazy(() => getPreferencesHost().loadContextMenuEditor());
export const LanguageServersSettings = lazy(() =>
  import('./LanguageServersSettings').then((module) => ({
    default: module.LanguageServersSettings,
  })),
);
export const PluginsSettings = lazy(() =>
  import('./PluginsSettings').then((module) => ({
    default: module.PluginsSettings,
  })),
);
export const prefetchPlugins = () => void import('./PluginsSettings');
export const prefetchLanguageServers = () => void import('./LanguageServersSettings');
export const prefetchThemeEditor = () => void getPreferencesHost().loadThemeEditor();
export const prefetchLayoutEditor = () => void getPreferencesHost().loadLayoutEditor();
export const prefetchContextMenuEditor = () => void getPreferencesHost().loadContextMenuEditor();
export const prefetchProfileEditor = () => void getPreferencesHost().loadProfileStackEditor();
export const prefetchJsonView = () => getPreferencesHost().prefetchJsonView();
