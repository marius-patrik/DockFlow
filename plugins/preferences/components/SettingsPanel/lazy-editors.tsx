import { lazy } from 'react';

/**
 * The Plugins view is code-split out of the Settings chunk so opening
 * the panel only loads the form. The other domains' sub-editor views
 * (theme, profiles, context menu, language servers, host access,
 * account, workspaces, remote servers, JSON/Monaco) reach the editor
 * through the preferences host registry, lazy in the client glue;
 * nav hover/focus prefetches them via host.prefetchSubEditors.
 */
export const PluginsSettings = lazy(() =>
  import('../settings/PluginsSettings').then((module) => ({
    default: module.PluginsSettings,
  })),
);
export const prefetchPlugins = () => void import('../settings/PluginsSettings');
