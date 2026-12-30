import { lazy } from 'react';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';

/**
 * Heavy sub-views are code-split out of the Settings chunk so opening the
 * panel only loads the form: Monaco (via `@/lib/monaco`, which imports the
 * full monaco-editor) is only needed for the JSON tab, the theme editor
 * mounts ~128 variable rows, and the colour picker pulls react-colorful.
 * Nav hover/focus prefetches them so the click still feels instant.
 */
export const ThemeEditor = lazy(() =>
  import('@dockflow/plugin-appearance/components/ThemeEditor').then((module) => ({
    default: module.ThemeEditor,
  })),
);
export const ProfileStackEditor = lazy(() =>
  import('@/components/ProfileStackEditor').then((module) => ({
    default: module.ProfileStackEditor,
  })),
);
export const ContextMenuEditor = lazy(() =>
  import('@/components/ContextMenuEditor').then((module) => ({
    default: module.ContextMenuEditor,
  })),
);
export const LanguageServersSettings = lazy(() =>
  import('@/components/LanguageServersSettings').then((module) => ({
    default: module.LanguageServersSettings,
  })),
);
export const PluginsSettings = lazy(() =>
  import('@/components/settings/PluginsSettings').then((module) => ({
    default: module.PluginsSettings,
  })),
);
export const prefetchPlugins = () => void import('@/components/settings/PluginsSettings');
export const prefetchLanguageServers = () => void import('@/components/LanguageServersSettings');
export const prefetchThemeEditor = () =>
  void import('@dockflow/plugin-appearance/components/ThemeEditor');
export const prefetchContextMenuEditor = () => void import('@/components/ContextMenuEditor');
export const prefetchProfileEditor = () => void import('@/components/ProfileStackEditor');
export const prefetchJsonView = () => {
  fireAndForget('preload monaco editor module', import('@monaco-editor/react'));
  fireAndForget('preload monaco module', import('@/lib/monaco'));
};
