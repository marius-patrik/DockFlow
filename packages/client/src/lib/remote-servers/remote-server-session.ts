/**
 * Per-server login/session model (.agents/notes/plans/remote-server-login.md).
 *
 * A session is bound to exactly one registry entry. Switching server
 * starts a fresh session; nothing (cookies, query cache, sockets)
 * carries across. This module is the pure state machine + login
 * plan; the Tauri/companion runner that executes the plan and the
 * endpoint plumbing are later slices.
 */
export type RemoteServerSessionStatus =
  'disconnected' | 'connecting' | 'authenticating' | 'connected' | 'error';

export interface RemoteServerSession {
  serverId: string;
  status: RemoteServerSessionStatus;
  /** System username the server verified; never client-asserted. */
  verifiedUsername: string | null;
  error: string | null;
  /** Epoch ms of the last status change; injected for testability. */
  updatedAt: number;
}

export const TRANSITIONS: Record<RemoteServerSessionStatus, RemoteServerSessionStatus[]> = {
  disconnected: ['connecting'],
  connecting: ['authenticating', 'error', 'disconnected'],
  authenticating: ['connected', 'error', 'disconnected'],
  connected: ['disconnected', 'error'],
  error: ['connecting', 'disconnected'],
};

export interface RemoteServerLoginPlan {
  /** How the client reaches/authenticates to this server. */
  kind: 'direct-origin' | 'ssh-forward';
  /** Origin the client talks to once the plan succeeds. */
  origin: string;
  /**
   * System OpenSSH argv (no shell) for ssh-forward, else null.
   * ssh-key auth is BatchMode (agent/keychain only, never a stored
   * passphrase); system-login leaves the OS/SSH password prompt to
   * OpenSSH itself — the password never enters Dockflow.
   */
  sshArgv: string[] | null;
  /** True when the user must answer an OS prompt (password/host key). */
  interactive: boolean;
}

export interface RemoteServerLoginOptions {
  /** Local port for the ssh -L forward; adjustable, collision-checked by caller. */
  localForwardPort?: number;
  /** Remote loopback port the Dockflow server listens on. */
  remotePort?: number;
  /** Host-key policy; 'ask' = TOFU fingerprint confirmation (default). */
  strictHostKeyChecking?: 'ask' | 'accept-new' | 'yes';
}
