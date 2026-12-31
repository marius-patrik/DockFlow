import {
  getActiveRemoteServer,
  setActiveRemoteServer,
} from '@dockflow/lib/remote-servers/active-endpoint';
import { isNativeClientOrigin } from '@dockflow/lib/remote-servers/native-client-origin';
import { activeRemoteServer } from './active-remote-server';
import { loadRemoteServerRegistry } from './remote-server-store';

/**
 * Synchronous endpoint initialisation, run before first render (and
 * therefore before the first session/tRPC query): the persisted
 * selection becomes the active endpoint immediately, instead of
 * waiting for the lazy startup gate's restore to win a race against
 * queries already firing at the serving origin. On native first
 * launch that race was fatal — queries hit the Tauri asset protocol,
 * got index.html back, and the malformed session payload crashed
 * React before the picker ever mounted. The gate's restore still
 * runs afterwards to handshake and settle needs-auth/connected;
 * this only decides where endpoints point from the first byte.
 * Idempotent: an already-active endpoint is left alone.
 */
export function initialiseActiveEndpoint(): void {
  if (getActiveRemoteServer()) return;
  const entry = activeRemoteServer(loadRemoteServerRegistry());
  if (entry && !isNativeClientOrigin(entry.origin)) {
    setActiveRemoteServer(entry);
  }
}
