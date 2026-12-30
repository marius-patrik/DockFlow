import { useSyncExternalStore } from 'react';
import { currentEndpointEpoch } from './current-endpoint-epoch';
import { subscribeActiveRemoteServer } from './subscribe-active-remote-server';

/** Endpoint epoch, for keying provider trees so a switch remounts them. */
export function useEndpointEpoch(): number {
  return useSyncExternalStore(
    subscribeActiveRemoteServer,
    currentEndpointEpoch,
    currentEndpointEpoch,
  );
}
