import type { PluginEnableScope } from './enable-state-types';

/**
 * Generated-index composition types (Cordis plan D4, issue #570):
 * the folder is the source of truth, the index is a projection of
 * folders + manifests, and persisted enable/order state layers on
 * top. A manifest is data the scanner reads without executing
 * plugin code; reading one never runs the plugin's `apply`.
 */

/** Which folder root a discovered plugin came from. */
export type PluginSource = 'in-tree' | 'data';

/**
 * The manifest data composition needs. Entry paths are relative to
 * the plugin folder; `null` is an explicit none (a server-only
 * plugin declares no client entry, and vice versa), never an
 * omitted field the loader has to guess at.
 */
export interface PluginManifest {
  /** Must equal the folder name; a mismatch is a diagnostic. */
  id: string;
  title: string;
  version: string;
  clientEntry: string | null;
  serverEntry: string | null;
  /** Services required before activation; absent means none. */
  inject?: readonly string[];
  /** Services this plugin provides; absent means none. */
  provides?: readonly string[];
  /** Declared capabilities (`db:<tables>`, `fs:<scope>`, `net`, …). */
  permissions?: readonly string[];
}

/**
 * One entry of a generated plugin index module: manifest metadata
 * plus the lazy import thunk for that side's entry. The client
 * module carries client thunks only, the server module server
 * thunks only; loading a thunk is what runs plugin code, and it
 * happens on enable, never to list.
 */
export interface GeneratedPluginEntry {
  id: string;
  title: string;
  version: string;
  inject: readonly string[];
  provides: readonly string[];
  permissions: readonly string[];
  load: () => Promise<unknown>;
}

/**
 * One folder the scanner found, in folder order (in-tree entries
 * first, then `.data` entries, each group sorted by id). The
 * scanner supplies facts composition cannot read itself: the
 * parsed manifest (or why it could not be read) and which declared
 * entry files are missing on disk.
 */
export interface DiscoveredPlugin {
  /** Folder name; the plugin id when the entry composes. */
  folderId: string;
  source: PluginSource;
  /** Folder path as the scanner reports it, for diagnostics. */
  path: string;
  /** Parsed manifest, or `null` when unreadable/schema-invalid. */
  manifest: PluginManifest | null;
  /** Why the manifest could not be read, when `manifest` is null. */
  manifestError?: string;
  /** Declared entry paths absent on disk; absent means none. */
  missingEntries?: readonly string[];
}

/**
 * A per-entry composition failure: the entry is excluded, every
 * other entry composes normally, and core boots. A diagnostic is
 * never a crash and never a silent skip.
 */
export interface PluginIndexDiagnostic {
  pluginId: string;
  /** Every folder path claiming this id (both, on a duplicate). */
  paths: string[];
  reason: string;
}

/** One composed plugin: manifest facts plus resolved enable state. */
export interface PluginIndexEntry {
  id: string;
  source: PluginSource;
  path: string;
  manifest: PluginManifest;
  enabled: boolean;
  enabledSource: PluginEnableScope | 'default';
  loadIndex: number;
}

/** The composed index: entries in load order, diagnostics named. */
export interface PluginIndex {
  entries: PluginIndexEntry[];
  diagnostics: PluginIndexDiagnostic[];
}
