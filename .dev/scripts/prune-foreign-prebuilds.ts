/**
 * Remove other platforms' native prebuilds from a staged server
 * tree (issue #1953). Sidecar packages ship `prebuilds/` for
 * every platform/arch (the bare-* family carries android, darwin,
 * win32 and both linux arches in one package); a platform archive
 * or integrated bundle must contain only its own. Foreign ELF
 * files are not inert: linuxdeploy deploys dependencies for
 * every ELF in the AppDir, and an android-ia32 `.bare` binary
 * failed the integrated Linux bundle with `Could not find
 * dependency: libm.so` (run 53162065632). Returns the removed
 * paths, relative to `stagingDir`, sorted.
 */
import { readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

export function pruneForeignPrebuilds(
  stagingDir: string,
  platform: string,
  arch: string,
): string[] {
  const keep = `${platform}-${arch}`;
  const removed: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      // Symlinked trees (dugite's git libexec) are never descended:
      // their targets live inside the same staged tree and are
      // visited by their real path.
      if (!entry.isDirectory()) continue;
      const full = path.join(dir, entry.name);
      if (entry.name !== 'prebuilds') {
        walk(full);
        continue;
      }
      for (const variant of readdirSync(full, { withFileTypes: true })) {
        if (!variant.isDirectory()) continue;
        if (variant.name === keep || variant.name.startsWith(`${keep}-`)) continue;
        rmSync(path.join(full, variant.name), { recursive: true, force: true });
        removed.push(path.relative(stagingDir, path.join(full, variant.name)));
      }
    }
  };
  walk(stagingDir);
  return removed.sort();
}
