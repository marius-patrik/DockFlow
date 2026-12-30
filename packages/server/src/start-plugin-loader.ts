import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  composePluginIndex,
  createPluginContext,
  EMPTY_PLUGIN_SCOPE_STATE,
  loadPluginEntry,
  type PluginHandle,
  type PluginIndex,
  type PluginIndexDiagnostic,
  type PluginScopeState,
} from '@dockflow/lib/plugin';
import type { PluginCatalogEntry } from './plugin-availability';
import type { PluginLoader, PluginLoaderOptions } from './plugin-loader';
import { scanPluginFolders } from './plugin-scan';
import { generatedServerPlugins } from './plugins.generated.server';
import { registerPluginAvailability } from './register-plugin-availability';

export async function startPluginLoader(options: PluginLoaderOptions): Promise<PluginLoader> {
  const log = options.log ?? ((message: string) => console.log(message));
  const context = createPluginContext();
  const generated = new Map(generatedServerPlugins.map((entry) => [entry.id, entry.load]));
  const handles = new Map<string, PluginHandle>();
  let index: PluginIndex = { entries: [], diagnostics: [] };
  let diagnostics: PluginIndexDiagnostic[] = [];
  let availableIds: string[] = [];
  let catalog: PluginCatalogEntry[] = [];
  const unregister = registerPluginAvailability({
    available: () => availableIds,
    catalog: () => catalog,
    diagnostics: () => diagnostics,
    reloadInstall: async (installState) => {
      await reload(installState);
    },
  });

  async function reload(installState: PluginScopeState): Promise<PluginIndex> {
    const discovered = scanPluginFolders(options);
    index = composePluginIndex(discovered, {
      install: installState,
      account: EMPTY_PLUGIN_SCOPE_STATE,
    });
    const composedIds = new Set(index.entries.map((entry) => entry.id));
    availableIds = discovered
      .filter((found) => composedIds.has(found.folderId))
      .map((found) => found.folderId);
    diagnostics = [...index.diagnostics];
    const wanted = new Map(
      index.entries
        .filter((entry) => entry.enabled && entry.manifest.serverEntry !== null)
        .map((entry) => [entry.id, entry]),
    );
    for (const [id, handle] of handles) {
      if (!wanted.has(id)) {
        handles.delete(id);
        await handle.dispose().catch((error: unknown) => {
          ignoreCaughtError(
            'composed ids in plugin loader',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
        log(`[plugins] disabled ${id}`);
      }
    }
    for (const entry of index.entries) {
      if (!wanted.has(entry.id) || handles.has(entry.id)) continue;
      const serverEntry = entry.manifest.serverEntry as string;
      const load =
        entry.source === 'in-tree' && generated.has(entry.id)
          ? (generated.get(entry.id) as () => Promise<unknown>)
          : () => import(pathToFileURL(path.join(entry.path, serverEntry)).href);
      const result = await loadPluginEntry(context, entry.id, load);
      if (result.handle !== null) {
        handles.set(entry.id, result.handle);
        log(`[plugins] enabled ${entry.id} (${entry.source})`);
      } else {
        diagnostics.push({ pluginId: entry.id, paths: [entry.path], reason: result.error });
      }
    }
    for (const diagnostic of diagnostics) {
      log(`[plugins] ${diagnostic.pluginId}: ${diagnostic.reason}`);
    }
    const composed = new Map(index.entries.map((entry) => [entry.id, entry]));
    catalog = availableIds.flatMap((id) => {
      const entry = composed.get(id);
      if (!entry) return [];
      return [
        {
          id: entry.id,
          title: entry.manifest.title,
          version: entry.manifest.version,
          source: entry.source,
          path: entry.path,
          hasClientEntry: entry.manifest.clientEntry !== null,
          hasServerEntry: entry.manifest.serverEntry !== null,
          serverRunning: handles.has(entry.id),
          inject: [...(entry.manifest.inject ?? [])],
          provides: [...(entry.manifest.provides ?? [])],
          permissions: [...(entry.manifest.permissions ?? [])],
        },
      ];
    });
    return index;
  }

  await reload(options.installState);
  log(
    `[plugins] available: ${index.entries.map((entry) => entry.id).join(', ') || '(none)'}; ` +
      `enabled: ${[...handles.keys()].join(', ') || '(none)'}`,
  );

  return {
    get index() {
      return index;
    },
    get diagnostics() {
      return diagnostics;
    },
    context,
    reload,
    dispose: async () => {
      unregister();
      for (const handle of handles.values()) {
        await handle.dispose().catch((error: unknown) => {
          ignoreCaughtError(
            'composed ids in plugin loader',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
      }
      handles.clear();
    },
  };
}
