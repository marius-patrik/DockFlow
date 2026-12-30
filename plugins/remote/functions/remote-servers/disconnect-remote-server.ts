import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import type { RemoteSessionState } from './connect-remote-server';
import { setState } from './connect-remote-server-set-state';
import { remoteSessionState } from './remote-session-state';
import { setActiveRemoteServer } from './set-active-remote-server';

/** Back to same-origin: epoch bump + teardown + tunnel stop. */
export function disconnectRemoteServer(): RemoteSessionState {
  remoteSessionState.attempt += 1;
  remoteSessionState.pendingHostKey = null;
  remoteSessionState.lastSwitch = null;
  const tunnel = remoteSessionState.activeTunnel;
  remoteSessionState.activeTunnel = null;
  if (tunnel)
    void tunnel.runner.stopTunnel(tunnel.serverId).catch((error) => {
      reportCaughtError('stop remote tunnel on disconnect', error);
    });
  setActiveRemoteServer(null);
  return setState({ status: 'same-origin' });
}
