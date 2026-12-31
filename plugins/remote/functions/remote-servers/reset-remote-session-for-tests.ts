import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { setState } from './connect-remote-server-set-state';
import { remoteSessionState } from './remote-session-state';
import { setActiveRemoteServer } from './set-active-remote-server';

/** Test seam: module state is a singleton by design. */
export function resetRemoteSessionForTests(): void {
  remoteSessionState.attempt += 1;
  remoteSessionState.restoreAttempted = false;
  remoteSessionState.pendingHostKey = null;
  remoteSessionState.lastSwitch = null;
  const tunnel = remoteSessionState.activeTunnel;
  remoteSessionState.activeTunnel = null;
  if (tunnel)
    void tunnel.runner.stopTunnel(tunnel.serverId).catch((error) => {
      reportCaughtError('stop remote tunnel on reset', error);
    });
  setActiveRemoteServer(null);
  setState({ status: 'same-origin' });
}
