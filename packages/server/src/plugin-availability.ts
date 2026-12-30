import type { PluginScopeState, PluginSource } from '@dockflow/lib/plugin';

/**
 * Which plugins the folder currently makes available, in folder
 * order (Cordis plan decision D3, issue #570): availability is
 * dictated by the plugin folder, never by stored state. The
 * server plugin loader (`plugin-loader.ts`) registers its composed
 * scan here at boot and on every folder change; before it
 * registers, no plugin is available and enable state resolves to
 * an empty load order while stored choices stay intact.
 *
 * The registration also carries the manifest catalog the plugins
 * UI lists (title/version/source/services/permissions, whether
 * each side has an entry, whether the server entry is running)
 * and the install-scope reload hook, so an install-level
 * enable/disable/reorder edit through `plugins.*` re-composes the
 * loader immediately instead of waiting for a restart or a folder
 * change. Listing never executes plugin code: the catalog is
 * manifest data the scanner already read.
 */

/** One available plugin's manifest facts, as the plugins UI lists them. */
export interface PluginCatalogEntry {
  id: string;
  title: string;
  version: string;
  source: PluginSource;
  /** Folder path as the scanner reports it. */
  path: string;
  /** The manifest declares a client entry. */
  hasClientEntry: boolean;
  /** The manifest declares a server entry. */
  hasServerEntry: boolean;
  /** The server entry is loaded and running on this install. */
  serverRunning: boolean;
  inject: string[];
  provides: string[];
  permissions: string[];
}

export interface PluginDiagnostic {
  pluginId: string;
  paths: string[];
  reason: string;
}

/** What the loader registers: availability, catalog, diagnostics, reload. */
export interface PluginHostRegistration {
  available: () => readonly string[];
  catalog?: (() => readonly PluginCatalogEntry[]) | undefined;
  diagnostics?: (() => readonly PluginDiagnostic[]) | undefined;
  /** Re-compose against new install-scope state (enable/order edit). */
  reloadInstall?: ((installState: PluginScopeState) => Promise<void>) | undefined;
}

let registration: PluginHostRegistration | null = null;

/** Register the folder scan; returns a function that unregisters it. */
export function registerPluginAvailability(
  next: PluginHostRegistration | (() => readonly string[]),
  diagnostics?: () => readonly PluginDiagnostic[],
): () => void {
  const resolved: PluginHostRegistration =
    typeof next === 'function' ? { available: next, diagnostics } : next;
  registration = resolved;
  return () => {
    if (registration === resolved) registration = null;
  };
}

/** Available plugin ids in folder order, deduplicated. */
export function availablePluginIds(): string[] {
  return [...new Set(registration?.available() ?? [])];
}

/** Manifest catalog for the available plugins, in folder order. */
export function pluginCatalog(): PluginCatalogEntry[] {
  const available = new Set(availablePluginIds());
  const seen = new Set<string>();
  return (registration?.catalog?.() ?? []).filter((entry) => {
    if (!available.has(entry.id) || seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
}

/** Per-entry composition/load diagnostics from the latest scan. */
export function pluginDiagnostics(): PluginDiagnostic[] {
  return [...(registration?.diagnostics?.() ?? [])];
}

/**
 * Re-compose the loader against edited install-scope state.
 * Resolves to a diagnostic when the reload itself fails (the edit
 * is already persisted; the failure must be visible, never silent)
 * and to null when it applied or no loader is registered.
 */
export async function reloadPluginsForInstallState(
  installState: PluginScopeState,
): Promise<PluginDiagnostic | null> {
  const reload = registration?.reloadInstall;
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
