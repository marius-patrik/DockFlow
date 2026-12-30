import type { PluginContext } from '@dockflow/lib/plugin';
import { pluginContextHolder } from './plugin-host';

/** The client plugin context, once the host has started. */
export function clientPluginContext(): PluginContext | null {
  return pluginContextHolder.current;
}
