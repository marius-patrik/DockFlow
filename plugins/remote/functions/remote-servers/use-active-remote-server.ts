import {
  currentEndpointEpoch,
  getActiveRemoteServer,
  subscribeActiveRemoteServer,
} from '@dockflow/lib/remote-servers/active-endpoint';
import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { useSyncExternalStore } from 'react';
import type { RemoteSessionState } from './connect-remote-server';
import { getRemoteSessionState } from './get-remote-session-state';
import { subscribeRemoteSession } from './subscribe-remote-session';

/** Active remote server entry, re-rendering the caller on switch. */
export function useActiveRemoteServer(): RemoteServerEntry | null {
  return useSyncExternalStore(
    subscribeActiveRemoteServer,
    getActiveRemoteServer,
    getActiveRemoteServer,
  );
}

/** Session wiring state (connecting/connected/needs-auth/error/TOFU). */
export function useRemoteSessionState(): RemoteSessionState {
  return useSyncExternalStore(subscribeRemoteSession, getRemoteSessionState, getRemoteSessionState);
}

/** Endpoint epoch, for keying provider trees so a switch remounts them. */
export function useEndpointEpoch(): number {
  return useSyncExternalStore(
    subscribeActiveRemoteServer,
    currentEndpointEpoch,
    currentEndpointEpoch,
  );
}
