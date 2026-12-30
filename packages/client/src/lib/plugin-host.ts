import type { PluginContext } from '@dockflow/lib/plugin';

/**
 * Shared slot for the client plugin context (Cordis plan D4, issue
 * #570): start-client-plugins fills it once the host has started;
 * client-plugin-context reads it. Split units share this holder so
 * neither owns the other's state.
 */
export const pluginContextHolder: { current: PluginContext | null } = { current: null };
