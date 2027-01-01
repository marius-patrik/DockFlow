import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import type { ConnectRemoteServerDeps, RemoteSessionState } from './connect-remote-server';
import type { SshRunner } from './ssh-login/ssh-runner';

/** Shared mutable session state for the split connect-remote-server units. */
export const remoteSessionState = {
  state: { status: 'same-origin' } as RemoteSessionState,
  attempt: 0,
  restoreAttempted: false,
  pendingHostKey: null as {
    entry: RemoteServerEntry;
    deps: ConnectRemoteServerDeps;
    fingerprint: string;
  } | null,
  /** Tunnel serving the currently active endpoint, if ssh-forward. */
  activeTunnel: null as { serverId: string; runner: SshRunner } | null,
  /** Last successful switch, for needs-auth recheck after sign-in. */
  lastSwitch: null as {
    entry: RemoteServerEntry;
    effective: RemoteServerEntry;
    deps: ConnectRemoteServerDeps;
    verifiedUsername: string | null;
    challengeIdentity: string | null;
    version: string | null;
  } | null,
  listeners: new Set<() => void>(),
};
