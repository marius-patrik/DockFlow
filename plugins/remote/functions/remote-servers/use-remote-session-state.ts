import { useSyncExternalStore } from 'react';
import type { RemoteSessionState } from './connect-remote-server';
import { getRemoteSessionState } from './get-remote-session-state';
import { subscribeRemoteSession } from './subscribe-remote-session';

/** Session wiring state (connecting/connected/needs-auth/error/TOFU). */
export function useRemoteSessionState(): RemoteSessionState {
  return useSyncExternalStore(subscribeRemoteSession, getRemoteSessionState, getRemoteSessionState);
}
