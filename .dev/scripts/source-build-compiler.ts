import { spawnSync } from 'node:child_process';

/** Prefer clang for source builds when present: measured on
 * LibreDWG 0.15's largest translation units, gcc cc1 peaks above
 * 3 GB RSS where clang stays under 1 GB, which decides whether a
 * small host or CI runner finishes the build at all. $CC wins. */
export function sourceBuildCompiler(
  env: Record<string, string | undefined> = process.env,
  probe: (bin: string) => boolean = (bin) =>
    spawnSync(bin, ['--version'], { encoding: 'utf8', timeout: 10_000 }).status === 0,
): string | undefined {
  if (env.CC) return env.CC;
  return probe('clang') ? 'clang' : undefined;
}
