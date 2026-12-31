import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

/**
 * Content fingerprint of a plugin folder (Cordis plan D2/D4,
 * issue #570): the loader compares it across reloads to decide
 * whether a running drop-in was edited in `.data/plugins/` and
 * must be disposed and re-imported, because a plain dynamic
 * import of the same path returns the cached module graph.
 * `node_modules` and `.git` are excluded (dependencies are not
 * plugin source; the snapshot symlinks them instead), and very
 * large files contribute size, mtime and head/tail bytes so a
 * plugin shipping assets still fingerprints in bounded time.
 */

const SKIPPED_DIRS = new Set(['node_modules', '.git']);
const FULL_HASH_LIMIT_BYTES = 8 * 1024 * 1024;
const EDGE_BYTES = 64 * 1024;

function walk(folder: string, relative: string, files: string[]): void {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory() && SKIPPED_DIRS.has(entry.name)) continue;
    const childRelative = relative ? `${relative}/${entry.name}` : entry.name;
    const childPath = path.join(folder, entry.name);
    // Follow symlinks: a symlinked source file is still source.
    let isDirectory = entry.isDirectory();
    let isFile = entry.isFile();
    if (entry.isSymbolicLink()) {
      try {
        const stat = statSync(childPath);
        isDirectory = stat.isDirectory();
        isFile = stat.isFile();
      } catch {
        // Broken symlink: record the name so fixing it changes
        // the fingerprint and triggers a reload.
        files.push(childRelative);
        continue;
      }
    }
    if (isDirectory) walk(childPath, childRelative, files);
    else if (isFile) files.push(childRelative);
  }
}

export function pluginFolderFingerprint(folder: string): string {
  const files: string[] = [];
  walk(folder, '', files);
  files.sort();
  const hash = createHash('sha256');
  for (const relative of files) {
    const filePath = path.join(folder, relative);
    hash.update(relative);
    hash.update('\0');
    try {
      const stat = statSync(filePath);
      hash.update(String(stat.size));
      hash.update('\0');
      if (stat.size <= FULL_HASH_LIMIT_BYTES) {
        hash.update(readFileSync(filePath));
      } else {
        const content = readFileSync(filePath);
        hash.update(String(Math.trunc(stat.mtimeMs)));
        hash.update(content.subarray(0, EDGE_BYTES));
        hash.update(content.subarray(content.length - EDGE_BYTES));
      }
    } catch {
      hash.update('unreadable');
    }
    hash.update('\0');
  }
  return hash.digest('hex');
}
