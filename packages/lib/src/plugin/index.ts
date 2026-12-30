/**
 * `@dockflow/lib/plugin` — the only plugin API surface Dockflow code
 * imports. Cordis (`cordis`, exact-pinned in `packages/lib`) stays
 * behind this facade; plugins never import it directly.
 */
export { Service as PluginService } from 'cordis';
export { applyPluginScopeChange } from './apply-plugin-scope-change';
export { composePluginIndex } from './compose-plugin-index';
export { createPluginContext } from './create-plugin-context';
export { definePlugin, type PluginDefinition } from './define-plugin';
export { enablePlugin } from './enable-plugin';
export {
  EMPTY_PLUGIN_SCOPE_STATE,
  PLUGIN_ID_PATTERN,
  type PluginEnableScope,
  type PluginEnableState,
  type PluginScopeChange,
  type PluginScopeState,
  type ResolvedPlugin,
} from './enable-state-types';
export { isPluginId } from './is-plugin-id';
export { type LoadPluginEntryResult, loadPluginEntry } from './load-plugin-entry';
export {
  type ParsePluginManifestResult,
  parsePluginManifest,
} from './parse-plugin-manifest';
export { parsePluginScopeState } from './parse-plugin-scope-state';
export type {
  DiscoveredPlugin,
  GeneratedPluginEntry,
  PluginIndex,
  PluginIndexDiagnostic,
  PluginIndexEntry,
  PluginManifest,
  PluginSource,
} from './plugin-index-types';
export {
  type RenderedPluginIndex,
  type RenderPluginIndexOptions,
  renderPluginIndex,
} from './render-plugin-index';
export { resolvePluginLoadOrder } from './resolve-plugin-load-order';
export type {
  Disposable,
  DockflowPlugin,
  PluginContext,
  PluginEffect,
  PluginHandle,
  PluginInject,
} from './types';
export { PluginState } from './types';
