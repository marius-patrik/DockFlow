import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  type DiscoveredPlugin,
  type PluginSource,
  parsePluginManifest,
} from '@dockflow/lib/plugin';

/**
 * Folder scan for plugin discovery (Cordis plan D4, issue #570):
 * the folder is the source of truth, so availability is exactly
 * the folders present under the in-tree `plugins/` root and the
 * runtime `.data/plugins/` root, in that order, each group sorted
 * by folder name. Discovery reads `manifest.json` only — listing
 * plugins never executes plugin code — and reports facts
 * composition cannot read itself: the parsed manifest (or why it
 * could not be read) and which declared entry files are missing.
 * A symlinked folder counts — linking a plugin under development
 * into `.data/plugins/` is a drop-in — and a broken symlink
 * surfaces as a missing-manifest diagnostic instead of vanishing.
 * A missing root scans empty; core boots with zero plugins.
 */

export interface PluginFolderRoots {
  /** In-tree plugins root (`<repo>/plugins`); may not exist yet. */
  inTreeRoot: string;
  /** Runtime drop-in root (`<repo>/.data/plugins`). */
  dataRoot: string;
}

function scanRoot(root: string, source: PluginSource): DiscoveredPlugin[] {
  if (!existsSync(root)) return [];
  const folders = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
    .map((entry) => entry.name)
    .sort();
  return folders.map((folderId) => {
    const folderPath = path.join(root, folderId);
    const manifestPath = path.join(folderPath, 'manifest.json');
    if (!existsSync(manifestPath)) {
      return {
        folderId,
        source,
        path: folderPath,
        manifest: null,
        manifestError: 'manifest.json is missing',
      };
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(readFileSync(manifestPath, 'utf8'));
    } catch (error) {
      return {
        folderId,
        source,
        path: folderPath,
        manifest: null,
        manifestError: `manifest.json is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
    const { manifest, error } = parsePluginManifest(parsed, source);
    if (manifest === null) {
      return { folderId, source, path: folderPath, manifest: null, manifestError: error };
    }
    const declared = [manifest.clientEntry, manifest.serverEntry].filter(
      (entry): entry is string => entry !== null,
    );
    const missingEntries = declared.filter((entry) => !existsSync(path.join(folderPath, entry)));
    return {
      folderId,
      source,
      path: folderPath,
      manifest,
      ...(missingEntries.length > 0 ? { missingEntries } : {}),
    };
  });
}

export function scanPluginFolders(roots: PluginFolderRoots): DiscoveredPlugin[] {
  return [...scanRoot(roots.inTreeRoot, 'in-tree'), ...scanRoot(roots.dataRoot, 'data')];
}
