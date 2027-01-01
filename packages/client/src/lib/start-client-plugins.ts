import {
  composePluginIndex,
  createPluginContext,
  type DiscoveredPlugin,
  loadPluginEntry,
  type PluginEnableState,
  type PluginIndexDiagnostic,
} from '@dockflow/lib/plugin';
import { endpointFetch } from '@dockflow/plugin-remote/functions/remote-servers/endpoint-fetch';
import { endpointUrl } from '@dockflow/plugin-remote/functions/remote-servers/endpoint-url';
import type { AppRouter } from '@dockflow/server/trpc';
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import { pluginContextHolder } from './plugin-host';
import { generatedClientPlugins } from './plugins.generated.client';
import { TRPC_MAX_URL_LENGTH } from './trpc-max-url-length';

export async function startClientPlugins(): Promise<PluginIndexDiagnostic[]> {
  const { authClient } = await import('./auth-client');
  const session = await authClient.getSession().catch((error: unknown) => {
    console.warn('[plugins] session unavailable, loading no client plugins:', error);
    return null;
  });
  if (!session?.data) return [];
  const client = createTRPCClient<AppRouter>({
    links: [
      httpBatchLink({
        url: endpointUrl('/api/trpc'),
        maxURLLength: TRPC_MAX_URL_LENGTH,
        fetch: (input, init) => {
          if (!init) return endpointFetch(input);
          const { signal, ...rest } = init;
          return endpointFetch(input, { ...rest, ...(signal ? { signal } : {}) });
        },
      }),
    ],
  });
  let state: PluginEnableState;
  try {
    const presented = await client.plugins.state.query();
    state = { install: presented.install, account: presented.account };
  } catch (error) {
    console.warn('[plugins] enable state unavailable, loading no client plugins:', error);
    return [];
  }
  const discovered: DiscoveredPlugin[] = generatedClientPlugins.map((entry) => ({
    folderId: entry.id,
    source: 'in-tree',
    path: `plugins/${entry.id}`,
    manifest: {
      id: entry.id,
      title: entry.title,
      version: entry.version,
      clientEntry: 'generated',
      serverEntry: null,
      inject: entry.inject,
      provides: entry.provides,
      permissions: entry.permissions,
    },
  }));
  const index = composePluginIndex(discovered, state);
  const diagnostics = [...index.diagnostics];
  pluginContextHolder.current = createPluginContext();
  const thunks = new Map(generatedClientPlugins.map((entry) => [entry.id, entry.load]));
  for (const entry of index.entries) {
    if (!entry.enabled) continue;
    const load = thunks.get(entry.id);
    if (!load) continue;
    const result = await loadPluginEntry(pluginContextHolder.current, entry.id, load);
    if (result.handle !== null) {
      console.log(`[plugins] enabled ${entry.id} (client)`);
    } else {
      diagnostics.push({ pluginId: entry.id, paths: [entry.path], reason: result.error });
    }
  }
  for (const diagnostic of diagnostics) {
    console.warn(`[plugins] ${diagnostic.pluginId}: ${diagnostic.reason}`);
  }
  return diagnostics;
}
