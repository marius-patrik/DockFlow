/**
 * `@dockflow/lib/plugin` — the only plugin API surface Dockflow code
 * imports. Cordis (`cordis`, exact-pinned in `packages/lib`) stays
 * behind this facade; plugins never import it directly.
 */
export { Service as PluginService } from 'cordis';
export { createPluginContext } from './create-plugin-context';
export { definePlugin, type PluginDefinition } from './define-plugin';
export { enablePlugin } from './enable-plugin';
export type {
  Disposable,
  DockflowPlugin,
  PluginContext,
  PluginEffect,
  PluginHandle,
  PluginInject,
} from './types';
export { PluginState } from './types';
