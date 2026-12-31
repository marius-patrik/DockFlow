import type { PluginScopeState } from '@dockflow/lib/plugin';
import { type PluginDiagnostic, pluginRegistrationHolder } from './plugin-availability';

/**
 * Re-compose the loader against edited install-scope state.
 * Resolves to a diagnostic when the reload itself fails (the edit
 * is already persisted; the failure must be visible, never silent)
 * and to null when it applied or no loader is registered.
 */
export async function reloadPluginsForInstallState(
  installState: PluginScopeState,
): Promise<PluginDiagnostic | null> {
  const reload = pluginRegistrationHolder.current?.reloadInstall;
  if (!reload) return null;
  try {
    await reload(installState);
    return null;
  } catch (error) {
    const reason = `install-scope reload failed: ${
      error instanceof Error ? error.message : String(error)
    }`;
    console.error(`[plugins] ${reason}`);
    return { pluginId: 'install', paths: [], reason };
  }
}
