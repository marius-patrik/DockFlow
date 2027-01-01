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

/**
 * Remove embedded-Postgres procedural-language extensions from a staged
 * server tree. Dockflow never creates a plpython extension, and
 * the shipped PL/Python, PL/Perl and PL/Tcl extensions link
 * `libpython3.6m.so.1.0` / `libperl.so.5.26` / libtcl, which no
 * current runner or user system provides: linuxdeploy deploys
 * dependencies for every ELF in the integrated AppDir and failed
 * the Linux bundle on each in turn (runs 53176754184,
 * 53182812296), blocking the whole dev release publish.
 * PL/pgSQL stays: it is core and links only Postgres libraries.
 * Returns the removed paths, relative to `stagingDir`, sorted.
 */
export function pruneProceduralLanguageExtensions(stagingDir: string): string[] {
  const removed: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!/(plpython3|plperl|pltcl)/i.test(entry.name)) continue;
      if (!/\.(so|dll|dylib)$/i.test(entry.name)) continue;
      rmSync(full, { force: true });
      removed.push(path.relative(stagingDir, full));
    }
  };
  walk(stagingDir);
  return removed.sort();
}
