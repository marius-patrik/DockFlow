import { rm } from 'node:fs/promises';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { RELAY_DIR, relays } from './video-network';

export async function stopRelay(id: string): Promise<boolean> {
  const session = relays.get(id);
  if (!session) return false;
  relays.delete(id);
  session.proc?.kill();
  await rm(path.join(RELAY_DIR, id), { recursive: true, force: true }).catch((error: unknown) => {
    ignoreCaughtError(
      'stop relay in video network',
      error,
      'best-effort teardown; the primary outcome is already decided',
    );
  });
  return true;
}
