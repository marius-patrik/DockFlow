import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * Integration lock: one serial integrator across coordinators.
 * Returns the release function, or null while another integration
 * holds it. A lock whose owner died is stolen.
 */
export function acquireIntegrationLock(): (() => void) | null {
  const lockDir =
    process.env.DOCKFLOW_LAND_LOCK ?? path.join(tmpdir(), 'dockflow-merge-queue.lock');
  mkdirSync(path.dirname(lockDir), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      mkdirSync(lockDir);
      writeFileSync(path.join(lockDir, 'pid'), String(process.pid));
      const release = () => rmSync(lockDir, { recursive: true, force: true });
      process.on('exit', release);
      return release;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
      let ownerAlive = true;
      let pid: number | null = null;
      try {
        const parsed = Number(readFileSync(path.join(lockDir, 'pid'), 'utf8'));
        if (Number.isInteger(parsed) && parsed > 0) pid = parsed;
      } catch {
        pid = null;
      }
      if (pid !== null) {
        try {
          process.kill(pid, 0);
        } catch (err) {
          ownerAlive = (err as NodeJS.ErrnoException).code === 'EPERM';
        }
      } else {
        // No readable pid yet: a fresh lock is an owner between
        // mkdir and writing its pid, not a dead owner. Only an old
        // pid-less lock is abandoned and stealable, so two
        // integrators starting together cannot both take the lock.
        try {
          ownerAlive = Date.now() - statSync(lockDir).mtimeMs < 10_000;
        } catch {
          ownerAlive = false;
        }
      }
      if (ownerAlive) return null;
      rmSync(lockDir, { recursive: true, force: true });
    }
  }
  return null;
}
