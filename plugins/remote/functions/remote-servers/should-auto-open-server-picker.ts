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
 * Native (Tauri) first run is the opposite case: no server served
 * the client, so with nothing selected the picker always opens —
 * the alternative is API calls to the asset protocol and a black
 * screen.
 */
export function shouldAutoOpenServerPicker(
  registry: RemoteServerRegistry,
  origin: string | null,
): boolean {
  if (activeRemoteServer(registry)) return false;
  if (isNativeClientOrigin(origin)) return true;
  if (currentOriginServer(registry, origin)) return false;
  return true;
}
