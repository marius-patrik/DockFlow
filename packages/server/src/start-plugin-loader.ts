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
  type PluginIndexEntry,
  type PluginScopeState,
} from '@dockflow/lib/plugin';
import type { PluginCatalogEntry } from './plugin-availability';
import { pluginFolderFingerprint } from './plugin-folder-fingerprint';
import { type PluginLoader, type PluginLoaderOptions } from './plugin-loader';
import { scanPluginFolders } from './plugin-scan';
import { snapshotPluginFolder } from './plugin-snapshot';
import { generatedServerPlugins } from './plugins.generated.server';
import { registerPluginAvailability } from './register-plugin-availability';

/**
 * Server plugin loader (Cordis plan D2/D4 + runtime drop-ins,
 * issue #570): scan the in-tree `plugins/` and `.data/plugins/`
 * folders, compose the index against persisted install-scope
 * state (the folder is the source of truth, persisted state is
 * only enable/order choices), register the composed availability
 * so `plugins.state` resolves against real folders, and enable
 * each enabled plugin's server entry in load order — in-tree
 * entries through the generated index thunks, drop-ins by dynamic
 * import of a per-fingerprint snapshot of the user-edited folder
 * (`plugin-snapshot.ts`), so editing a drop-in reloads its whole
 * module graph instead of returning the cached one. Account-scope
 * choices layer on top per account in the client; the server
 * entry follows the install scope. Failure is per-entry: a
 * diagnostic is logged, siblings load, core boots.
 *
 * `reload()` re-scans and re-composes (folder added, removed or
 * edited; install state changed) and reconciles the running set
 * against the desired sequence of (id, folder fingerprint) in
 * load order: the longest matching prefix keeps running, the
 * rest dispose in reverse and re-enable in order. That one rule
 * covers enable, disable, removal, edit and reorder — a reorder
 * or an edit restarts exactly the plugins from the first point
 * of divergence onward, so apply order always matches the
 * persisted load order. Reloads serialize: a folder watcher and
 * an install-scope edit can never interleave two reconciles.
 */

interface RunningPlugin {
  id: string;
  fingerprint: string;
  handle: PluginHandle;
}

interface DesiredPlugin {
  entry: PluginIndexEntry;
  fingerprint: string;
}

/** Desired running sequence in load order, fingerprinted so an
 * in-place edit is a different desired state, not a no-op. */
function desiredRunning(
  entries: readonly PluginIndexEntry[],
  diagnostics: PluginIndexDiagnostic[],
): DesiredPlugin[] {
  const desired: DesiredPlugin[] = [];
  for (const entry of entries) {
    if (!entry.enabled || entry.manifest.serverEntry === null) continue;
    try {
      desired.push({ entry, fingerprint: pluginFolderFingerprint(entry.path) });
    } catch (error) {
      diagnostics.push({
        pluginId: entry.id,
        paths: [entry.path],
        reason: `plugin folder unreadable: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }
  return desired;
}

function buildCatalog(
  availableIds: readonly string[],
  entries: readonly PluginIndexEntry[],
  running: readonly RunningPlugin[],
): PluginCatalogEntry[] {
  const runningIds = new Set(running.map((plugin) => plugin.id));
  const composed = new Map(entries.map((entry) => [entry.id, entry]));
  return availableIds.flatMap((id) => {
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
        serverRunning: runningIds.has(entry.id),
        inject: [...(entry.manifest.inject ?? [])],
        provides: [...(entry.manifest.provides ?? [])],
        permissions: [...(entry.manifest.permissions ?? [])],
      },
    ];
  });
}

export async function startPluginLoader(options: PluginLoaderOptions): Promise<PluginLoader> {
  const log = options.log ?? ((message: string) => console.log(message));
  const context = createPluginContext();
  const generated = new Map(generatedServerPlugins.map((entry) => [entry.id, entry.load]));
  let running: RunningPlugin[] = [];
  let index: PluginIndex = { entries: [], diagnostics: [] };
  let diagnostics: PluginIndexDiagnostic[] = [];
  let availableIds: string[] = [];
  let catalog: PluginCatalogEntry[] = [];
  let disposed = false;
  let queue: Promise<unknown> = Promise.resolve();
  const unregister = registerPluginAvailability({
    available: () => availableIds,
    catalog: () => catalog,
    diagnostics: () => diagnostics,
    reloadInstall: async (installState) => {
      await reload(installState);
    },
  });

  function reload(installState: PluginScopeState): Promise<PluginIndex> {
    const run = queue.then(() => reloadNow(installState));
    // The queue itself never rejects; each caller still sees its
    // own reload's outcome through `run`.
    queue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async function disposeRunning(plugin: RunningPlugin, verb: string): Promise<void> {
    await plugin.handle.dispose().catch((error: unknown) => {
      ignoreCaughtError(
        'dispose plugin in loader',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    log(`[plugins] ${verb} ${plugin.id}`);
  }

  async function reloadNow(installState: PluginScopeState): Promise<PluginIndex> {
    if (disposed) return index;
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

    const desired = desiredRunning(index.entries, diagnostics);

    let keep = 0;
    while (
      keep < running.length &&
      keep < desired.length &&
      running[keep]?.id === desired[keep]?.entry.id &&
      running[keep]?.fingerprint === desired[keep]?.fingerprint
    ) {
      keep += 1;
    }
    const stopping = running.slice(keep).reverse();
    const wasRunning = new Map(running.map((plugin) => [plugin.id, plugin.fingerprint]));
    running = running.slice(0, keep);
    for (const plugin of stopping) {
      const stillDesired = desired.some((want) => want.entry.id === plugin.id);
      await disposeRunning(plugin, stillDesired ? 'reloading' : 'disabled');
    }

    for (const want of desired.slice(keep)) {
      const { entry, fingerprint } = want;
      const serverEntry = entry.manifest.serverEntry as string;
      const load = (): Promise<unknown> => {
        if (entry.source === 'in-tree' && generated.has(entry.id)) {
          return (generated.get(entry.id) as () => Promise<unknown>)();
        }
        if (entry.source === 'data') {
          const snapshot = snapshotPluginFolder(
            options.dataRoot,
            entry.id,
            entry.path,
            fingerprint,
          );
          return import(pathToFileURL(path.join(snapshot, serverEntry)).href);
        }
        return import(pathToFileURL(path.join(entry.path, serverEntry)).href);
      };
      const result = await loadPluginEntry(context, entry.id, load);
      if (result.handle !== null) {
        running.push({ id: entry.id, fingerprint, handle: result.handle });
        const verb = wasRunning.has(entry.id) ? 'reloaded' : 'enabled';
        log(`[plugins] ${verb} ${entry.id} (${entry.source})`);
      } else {
        diagnostics.push({ pluginId: entry.id, paths: [entry.path], reason: result.error });
      }
    }
    for (const diagnostic of diagnostics) {
      log(`[plugins] ${diagnostic.pluginId}: ${diagnostic.reason}`);
    }
    catalog = buildCatalog(availableIds, index.entries, running);
    return index;
  }

  await reload(options.installState);
  log(
    `[plugins] available: ${index.entries.map((entry) => entry.id).join(', ') || '(none)'}; ` +
      `enabled: ${running.map((plugin) => plugin.id).join(', ') || '(none)'}`,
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
      disposed = true;
      unregister();
      await queue;
      const stopping = running.reverse();
      running = [];
      for (const plugin of stopping) await disposeRunning(plugin, 'disabled');
    },
  };
}
