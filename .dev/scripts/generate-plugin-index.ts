/**
 * Generate the plugin index modules from the in-tree `plugins/`
 * folder scan (Cordis plan D4, issue #570). Adding a plugin is
 * adding a folder: this generator projects every valid manifest
 * into the client module (client-entry thunks only), the server
 * module (server-entry thunks only) and the services declaration
 * merge. `.data/plugins/` drop-ins compose at runtime and never
 * render into these files.
 *
 *   bun run plugins:index           regenerate (no-op when current)
 *   bun run plugins:index -- --check  exit 1 when a file has drifted
 *
 * Writes are atomic (temp file + rename) and a no-change
 * regeneration writes nothing, so dev-start generation causes no
 * HMR loop and no dirty tree.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { renderPluginIndex } from '../../packages/lib/src/plugin/render-plugin-index';
import { scanPluginFolders } from '../../packages/server/src/plugin-scan';

const root = path.resolve(import.meta.dir, '../..');

export const GENERATED_PLUGIN_INDEX_FILES = [
  'packages/client/src/lib/plugins.generated.client.ts',
  'packages/server/src/plugins.generated.server.ts',
  'packages/lib/src/plugin/services.generated.d.ts',
] as const;

export function renderGeneratedPluginIndex(repoRoot: string): {
  files: Map<string, string>;
  diagnostics: { pluginId: string; reason: string }[];
} {
  const discovered = scanPluginFolders({
    inTreeRoot: path.join(repoRoot, 'plugins'),
    dataRoot: path.join(repoRoot, '.data/plugins'),
  });
  const rendered = renderPluginIndex(discovered);
  return {
    files: new Map([
      [GENERATED_PLUGIN_INDEX_FILES[0], rendered.client],
      [GENERATED_PLUGIN_INDEX_FILES[1], rendered.server],
      [GENERATED_PLUGIN_INDEX_FILES[2], rendered.services],
    ]),
    diagnostics: rendered.diagnostics,
  };
}

if (import.meta.main) {
  const check = process.argv.includes('--check');
  const { files, diagnostics } = renderGeneratedPluginIndex(root);
  for (const diagnostic of diagnostics) {
    console.warn(`[plugins] ${diagnostic.pluginId}: ${diagnostic.reason}`);
  }
  const drifted: string[] = [];
  for (const [relative, content] of files) {
    const absolute = path.join(root, relative);
    const current = existsSync(absolute) ? readFileSync(absolute, 'utf8') : null;
    if (current === content) continue;
    drifted.push(relative);
    if (!check) {
      const temp = `${absolute}.tmp-${process.pid}`;
      writeFileSync(temp, content);
      renameSync(temp, absolute);
    }
  }
  if (check && drifted.length > 0) {
    console.error(
      `generated plugin index has drifted: ${drifted.join(', ')} — run \`bun run plugins:index\``,
    );
    process.exit(1);
  }
  console.log(
    drifted.length === 0
      ? 'generated plugin index is current'
      : `generated plugin index written: ${drifted.join(', ')}`,
  );
}
