import {
  disconnectRemoteServer as disconnect,
  type RemoteSessionState,
} from './connect-remote-server';

/**
 * Back to same-origin (web) / no server (native): epoch bump,
 * teardown and tunnel stop, via the canonical session wiring in
 * connect-remote-server.ts so the active endpoint that actually
 * serves auth/tRPC is the one cleared.
 */
export function disconnectRemoteServer(): RemoteSessionState {
  return disconnect();
}
