import { useSyncExternalStore } from 'react';
import { getActiveRemoteServer } from './get-active-remote-server';
import type { RemoteServerEntry } from './remote-server-types';
import { subscribeActiveRemoteServer } from './subscribe-active-remote-server';

/** Active remote server entry, re-rendering the caller on switch. */
export function useActiveRemoteServer(): RemoteServerEntry | null {
  return useSyncExternalStore(
    subscribeActiveRemoteServer,
    getActiveRemoteServer,
    getActiveRemoteServer,
  );
}
