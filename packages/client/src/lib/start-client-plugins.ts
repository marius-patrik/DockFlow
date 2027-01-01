import {
  composePluginIndex,
  createPluginContext,
  type DiscoveredPlugin,
  loadPluginEntry,
  type PluginEnableState,
  type PluginIndexDiagnostic,
} from '@dockflow/lib/plugin';
import { createDockflowTrpcClient } from './create-dockflow-trpc-client';
import { pluginContextHolder } from './plugin-host';
import { generatedClientPlugins } from './plugins.generated.client';

export async function startClientPlugins(): Promise<PluginIndexDiagnostic[]> {
  const { authClient } = await import('./auth-client');
  const session = await authClient.getSession().catch((error: unknown) => {
    console.warn('[plugins] session unavailable, loading no client plugins:', error);
    return null;
  });
  if (!session?.data) return [];
  const client = createDockflowTrpcClient();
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
