import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import path from 'node:path';

/**
 * Runtime snapshot of a `.data/plugins/<id>/` drop-in folder
 * (Cordis plan D2, issue #570). The user edits the folder in
 * place; importing the entry path directly would return Bun's
 * cached module graph for the whole process lifetime, so each
 * distinct folder fingerprint is copied once to
 * `<data parent>/plugin-runtime/<id>/<fingerprint>/` and the
 * entry imports from there — an edit is a new path, hence a
 * fresh module graph including sibling imports. The snapshot
 * sits beside the drop-in root so package resolution still
 * walks up to the install's `node_modules`; a plugin's own
 * `node_modules` is symlinked, not copied. Durable plugin data
 * belongs outside the plugin folder: snapshot writes do not
 * survive the next edit. Old generations are pruned after a
 * load so the runtime folder holds one copy per plugin.
 */

function pluginRuntimeRoot(dataRoot: string): string {
  return path.join(path.dirname(dataRoot), 'plugin-runtime');
}

export function snapshotPluginFolder(
  dataRoot: string,
  pluginId: string,
  folder: string,
  fingerprint: string,
): string {
  const generation = fingerprint.slice(0, 16);
  const pluginRoot = path.join(pluginRuntimeRoot(dataRoot), pluginId);
  const snapshot = path.join(pluginRoot, generation);
  if (!existsSync(path.join(snapshot, 'manifest.json'))) {
    mkdirSync(pluginRoot, { recursive: true });
    const staging = path.join(pluginRoot, `.staging-${generation}-${process.pid}`);
    rmSync(staging, { recursive: true, force: true });
    cpSync(folder, staging, {
      recursive: true,
      dereference: true,
      filter: (source) => {
        const name = path.basename(source);
        return name !== 'node_modules' && name !== '.git';
      },
    });
    const ownModules = path.join(folder, 'node_modules');
    if (existsSync(ownModules)) {
      symlinkSync(ownModules, path.join(staging, 'node_modules'), 'junction');
    }
    rmSync(snapshot, { recursive: true, force: true });
    renameSync(staging, snapshot);
  }
  // Prune superseded generations; the running module graph is
  // already loaded, so removing its files cannot unload it, and
  // the current generation stays for inspection.
  for (const entry of readdirSync(pluginRoot)) {
    if (entry !== generation) {
      rmSync(path.join(pluginRoot, entry), { recursive: true, force: true });
    }
  }
  return snapshot;
}
