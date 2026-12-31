import type { PluginScopeState, PluginSource } from '@dockflow/lib/plugin';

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

export const pluginRegistrationHolder: { current: PluginHostRegistration | null } = {
  current: null,
};
