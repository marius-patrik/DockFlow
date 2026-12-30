import { existsSync, type FSWatcher, mkdirSync, watch } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  composePluginIndex,
  createPluginContext,
  EMPTY_PLUGIN_SCOPE_STATE,
  loadPluginEntry,
  type PluginContext,
  type PluginHandle,
  type PluginIndex,
  type PluginIndexDiagnostic,
  type PluginIndexEntry,
  type PluginScopeState,
} from '@dockflow/lib/plugin';
import { type PluginCatalogEntry, registerPluginAvailability } from './plugin-availability';
import { pluginFolderFingerprint } from './plugin-folder-fingerprint';
import { type PluginFolderRoots, scanPluginFolders } from './plugin-scan';
import { snapshotPluginFolder } from './plugin-snapshot';
import { generatedServerPlugins } from './plugins.generated.server';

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

export interface PluginLoader {
  /** The currently composed index (entries in load order). */
  index: PluginIndex;
  /** Composition plus load diagnostics from the latest scan. */
  diagnostics: PluginIndexDiagnostic[];
  context: PluginContext;
  reload: (installState: PluginScopeState) => Promise<PluginIndex>;
  dispose: () => Promise<void>;
}

export interface PluginLoaderOptions extends PluginFolderRoots {
  installState: PluginScopeState;
  log?: (message: string) => void;
}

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

/**
 * Boot wiring for the server entrypoint: roots under the serving
 * root (env-overridable for packaged installs), install state
 * from the database, and a debounced watcher on the drop-in root
 * so adding, editing or removing a folder re-composes without a
 * restart. The drop-in root is created when missing — it is the
 * user-editable folder, so it exists to be dropped into even on
 * a packaged install that shipped without one — and a watcher
 * that dies (root replaced, platform error) is re-established
 * while the root exists. `dispose()` closes the watcher with
 * the loader. Every failure logs and leaves core serving.
 */
export async function startServerPlugins(root: string): Promise<PluginLoader> {
  const { readInstallPluginState } = await import('./plugin-scope');
  const roots: PluginFolderRoots = {
    inTreeRoot: process.env.DOCKFLOW_PLUGINS_DIR ?? path.join(root, 'plugins'),
    dataRoot: process.env.DOCKFLOW_DATA_PLUGINS_DIR ?? path.join(root, '.data/plugins'),
  };
  try {
    mkdirSync(roots.dataRoot, { recursive: true });
  } catch (error) {
    console.warn(
      `[plugins] drop-in folder ${roots.dataRoot} could not be created: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const readState = async (): Promise<PluginScopeState> => {
    try {
      return await readInstallPluginState();
    } catch (error) {
      console.warn(
        `[plugins] install state unreadable, composing with defaults: ${error instanceof Error ? error.message : String(error)}`,
      );
      return EMPTY_PLUGIN_SCOPE_STATE;
    }
  };
  const loader = await startPluginLoader({ ...roots, installState: await readState() });

  let watcher: FSWatcher | null = null;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const scheduleReload = (): void => {
    if (debounce) clearTimeout(debounce);
    debounce = setTimeout(() => {
      void readState()
        .then((state) => loader.reload(state))
        .catch((error: unknown) => {
          console.error('[plugins] reload failed:', error);
        });
    }, 250);
  };
  const scheduleWatchRetry = (): void => {
    if (closed || retry) return;
    retry = setTimeout(() => {
      retry = undefined;
      if (!closed && existsSync(roots.dataRoot)) {
        startWatch();
        scheduleReload();
      } else {
        scheduleWatchRetry();
      }
    }, 5000);
    retry.unref?.();
  };
  const startWatch = (): void => {
    if (closed || watcher) return;
    try {
      watcher = watch(roots.dataRoot, { recursive: true }, scheduleReload);
      watcher.on('error', (error: Error) => {
        console.warn(`[plugins] drop-in folder watch failed, retrying: ${error.message}`);
        watcher?.close();
        watcher = null;
        scheduleWatchRetry();
      });
    } catch (error) {
      console.warn(
        `[plugins] drop-in folder watch unavailable, retrying: ${error instanceof Error ? error.message : String(error)}`,
      );
      scheduleWatchRetry();
    }
  };
  startWatch();

  return {
    get index() {
      return loader.index;
    },
    get diagnostics() {
      return loader.diagnostics;
    },
    context: loader.context,
    reload: loader.reload,
    dispose: async () => {
      closed = true;
      if (debounce) clearTimeout(debounce);
      if (retry) clearTimeout(retry);
      watcher?.close();
      watcher = null;
      await loader.dispose();
    },
  };
}
