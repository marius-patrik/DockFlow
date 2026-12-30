import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { daemons } from './run-cli';

/**
 * Stop every managed per-account daemon after the managed binaries are
 * replaced (update apply / reinstall): a running tailscaled keeps
 * executing the old binary indefinitely, so without this the update
 * reports the new version while the node still runs the old one. The
 * next CLI call respawns the daemon from the new binary with the same
 * per-account state. Removing the map entry first keeps the crash
 * supervisor from restarting it as a "crash".
 */
export async function stopManagedTailscaleDaemons(): Promise<number> {
  const procs = [...daemons.values()];
  daemons.clear();
  for (const proc of procs) proc.kill();
  await Promise.all(
    procs.map((proc) =>
      proc.exited.catch((error: unknown) => {
        ignoreCaughtError(
          'stop managed tailscale daemons in run cli',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
      }),
    ),
  );
  return procs.length;
}
