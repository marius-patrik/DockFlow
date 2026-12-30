import type { PluginContext } from '@dockflow/lib/plugin';

export const pluginContextHolder: { current: PluginContext | null } = { current: null };
