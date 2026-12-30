import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { activeEndpointState } from './active-endpoint-state';

/**
 * Point every endpoint at `entry` (or back to same-origin with null).
 * Re-selecting the same id+origin is a no-op. Returns the epoch.
 */
export function setActiveRemoteServer(entry: RemoteServerEntry | null): number {
  if (
    entry?.id === activeEndpointState.active?.id &&
    entry?.origin === activeEndpointState.active?.origin
  )
    return activeEndpointState.epoch;
  activeEndpointState.active = entry;
  activeEndpointState.epoch += 1;
  for (const handler of activeEndpointState.teardownHandlers) {
    try {
      handler();
    } catch {
      // Teardown is best-effort; isolation comes from the epoch bump
      // and the provider remount, not from any single handler.
    }
  }
  for (const listener of activeEndpointState.listeners) listener();
  return activeEndpointState.epoch;
}
