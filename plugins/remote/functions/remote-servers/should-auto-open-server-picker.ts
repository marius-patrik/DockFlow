import { isNativeClientOrigin } from '@dockflow/lib/remote-servers/native-client-origin';
import type { RemoteServerRegistry } from '@dockflow/lib/remote-servers/remote-server-types';
import { currentOriginServer } from './current-origin-server';
import { activeRemoteServer } from './remote-server-registry-ops';

/**
 * Startup picker auto-open rule: only when no server is selected
 * AND the serving origin is not already a registry entry. The
 * seeded current-origin entry is deliberately not active (no
 * needs-auth trap), but it still means "this server" — auto-opening
 * Choose a server over the client it just served is a trap of its
 * own. The shell switcher stays available for a manual switch.
 * Native shell with no paired server always auto-opens: there is
 * no serving server to fall back to, only the black shell (#1899).
 */
export function shouldAutoOpenServerPicker(
  registry: RemoteServerRegistry,
  origin: string | null,
): boolean {
  const active = activeRemoteServer(registry);
  if (active && !isNativeClientOrigin(active.origin)) return false;
  if (isNativeClientOrigin(origin)) return true;
  if (currentOriginServer(registry, origin)) return false;
  return true;
}
