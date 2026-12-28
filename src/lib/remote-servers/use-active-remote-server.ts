import { useSyncExternalStore } from 'react';
import {
  currentEndpointEpoch,
  getActiveRemoteServer,
  subscribeActiveRemoteServer,
} from './active-endpoint';
import type { RemoteServerEntry } from './remote-server-types';

/** Active remote server entry, re-rendering the caller on switch. */
export function useActiveRemoteServer(): RemoteServerEntry | null {
  return useSyncExternalStore(
    subscribeActiveRemoteServer,
    getActiveRemoteServer,
    getActiveRemoteServer,
  );
}

/** Endpoint epoch, for keying provider trees so a switch remounts them. */
export function useEndpointEpoch(): number {
  return useSyncExternalStore(
    subscribeActiveRemoteServer,
    currentEndpointEpoch,
    currentEndpointEpoch,
  );
}
