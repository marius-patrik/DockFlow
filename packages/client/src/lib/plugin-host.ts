import type { PluginContext } from '@dockflow/lib/plugin';

/**
 * Shared holder for the client plugin context: start-client-plugins
 * sets it once the host has started, client-plugin-context reads it.
 * A holder object (not a reassigned export) so importers always see
 * the current value.
 */
export const pluginContextHolder: { current: PluginContext | null } = { current: null };
