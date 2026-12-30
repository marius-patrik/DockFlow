import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Batch verification gate shared by the manual integrators: run
 * the checkout's own preflight (changed-files format/lint/marker
 * checks) against the remote dev base, exactly as the land-queue
 * daemon does, so `bun run land` and merge-queue verify the batch
 * once before the direct push instead of pushing unverified.
 * Checkouts without a preflight script (temp repos) pass.
 */
export function batchPreflightGate(remote: string): (dir: string) => Promise<string | null> {
  return async (dir) => {
    const pkgPath = path.join(dir, 'package.json');
    if (!existsSync(pkgPath)) return null;
    let scripts: Record<string, string> | undefined;
    try {
      scripts = (JSON.parse(readFileSync(pkgPath, 'utf8')) as { scripts?: typeof scripts }).scripts;
    } catch {
      return 'package.json does not parse; batch held unpushed';
    }
    if (!scripts?.preflight) return null;
    const proc = Bun.spawn(['bun', 'run', 'preflight', '--', '--base', `${remote}/dev`], {
      cwd: dir,
      stdout: 'pipe',
      stderr: 'pipe',
    });
    const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
    return (await proc.exited) === 0 ? null : `batch preflight failed:\n${out.slice(-3000)}`;
  };
}
