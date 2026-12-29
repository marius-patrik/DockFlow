import { currentOriginServer } from './current-origin-server';
import { activeRemoteServer } from './remote-server-registry-ops';
import type { RemoteServerRegistry } from './remote-server-types';

/**
 * Startup picker auto-open rule: only when no server is selected
 * AND the serving origin is not already a registry entry. The
 * seeded current-origin entry is deliberately not active (no
 * needs-auth trap), but it still means "this server" — auto-opening
 * Choose a server over the client it just served is a trap of its
 * own. The shell switcher stays available for a manual switch.
 */
export function shouldAutoOpenServerPicker(
  registry: RemoteServerRegistry,
  origin: string | null,
): boolean {
  if (activeRemoteServer(registry)) return false;
  if (currentOriginServer(registry, origin)) return false;
  return true;
}
