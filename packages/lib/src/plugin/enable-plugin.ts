import type { DockflowPlugin, PluginContext, PluginHandle } from './types';

/**
 * Enable a plugin in `ctx`. The returned handle settles when the
 * plugin activates (or waits, pending, for its injected services);
 * `handle.dispose()` disables it and reverts its effects.
 */
export function enablePlugin<Config = void>(
  ctx: PluginContext,
  plugin: DockflowPlugin<Config>,
  ...args: undefined extends Config ? [config?: Config] : [config: Config]
): PluginHandle {
  return ctx.use(plugin, ...(args as [Config]));
}
