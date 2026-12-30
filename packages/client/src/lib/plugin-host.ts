import type { PluginContext } from '@dockflow/lib/plugin';

/**
 * Shared holder for the client plugin context (Cordis plan D4, issue
 * #570). `start-client-plugins` creates the context and stores it
 * here; `client-plugin-context` reads it back. Kept in its own module
 * so neither side needs the other's imports (the Cordis facade and
 * the tRPC client stay out of the initial chunk until the first
 * in-tree plugin lands).
 */
export const pluginContextHolder: { current: PluginContext | null } = { current: null };
