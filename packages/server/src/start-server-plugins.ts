import { watch } from 'node:fs';
import path from 'node:path';
import { EMPTY_PLUGIN_SCOPE_STATE, type PluginScopeState } from '@dockflow/lib/plugin';
import type { PluginLoader } from './plugin-loader';
import type { PluginFolderRoots } from './plugin-scan';
import { startPluginLoader } from './start-plugin-loader';

/**
 * Boot wiring for the server entrypoint: roots under the serving
 * root (env-overridable for packaged installs), install state
 * from the database, and a debounced watcher on the drop-in root
 * so adding/removing a folder re-composes without a restart.
 * Every failure logs and leaves core serving.
 */
export async function startServerPlugins(root: string): Promise<PluginLoader> {
  const { readInstallPluginState } = await import('./plugin-scope');
  const roots: PluginFolderRoots = {
    inTreeRoot: process.env.DOCKFLOW_PLUGINS_DIR ?? path.join(root, 'plugins'),
    dataRoot: process.env.DOCKFLOW_DATA_PLUGINS_DIR ?? path.join(root, '.data/plugins'),
  };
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
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    watch(roots.dataRoot, { recursive: true }, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void readState()
          .then((state) => loader.reload(state))
          .catch((error: unknown) => {
            console.error('[plugins] reload failed:', error);
          });
      }, 250);
    });
  } catch (error) {
    console.warn(
      `[plugins] drop-in folder watch unavailable, restart to rescan: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return loader;
}
