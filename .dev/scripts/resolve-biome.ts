import { existsSync } from 'node:fs';
import path from 'node:path';

/** Biome binary: this worktree's install, else the main checkout's
 * (linked worktrees share it via the git common dir), else PATH. */
export function resolveBiome(
  rootDir: string,
  commonDir: string | undefined,
  exists: (p: string) => boolean = existsSync,
): string {
  const candidates = [
    path.join(rootDir, 'node_modules', '.bin', 'biome'),
    ...(commonDir
      ? [path.join(path.resolve(rootDir, commonDir), '..', 'node_modules', '.bin', 'biome')]
      : []),
  ];
  return candidates.find((c) => exists(c)) ?? 'biome';
}
