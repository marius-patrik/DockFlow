import { buildSshLoginTarget } from './build-ssh-login-target';
import type { RemoteServerEntry } from './remote-server-types';

/**
 * Per-server login/session model (docs/plans/remote-server-login.md).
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

export function newRemoteServerSession(serverId: string, now: number): RemoteServerSession {
  return { serverId, status: 'disconnected', verifiedUsername: null, error: null, updatedAt: now };
}

const TRANSITIONS: Record<RemoteServerSessionStatus, RemoteServerSessionStatus[]> = {
  disconnected: ['connecting'],
  connecting: ['authenticating', 'error', 'disconnected'],
  authenticating: ['connected', 'error', 'disconnected'],
  connected: ['disconnected', 'error'],
  error: ['connecting', 'disconnected'],
};

/** Guarded transition: illegal moves return the session unchanged. */
export function transitionRemoteServerSession(
  session: RemoteServerSession,
  status: RemoteServerSessionStatus,
  now: number,
  patch: Partial<Pick<RemoteServerSession, 'verifiedUsername' | 'error'>> = {},
): RemoteServerSession {
  if (!TRANSITIONS[session.status].includes(status)) return session;
  return {
    ...session,
    status,
    updatedAt: now,
    verifiedUsername:
      status === 'disconnected' ? null : (patch.verifiedUsername ?? session.verifiedUsername),
    error: status === 'error' ? (patch.error ?? 'Connection failed') : null,
  };
}

/**
 * Teardown on switch/logout: idempotent from every status, clears
 * the verified username and error. The caller kills the ssh-forward
 * process, drops sockets and resets per-server caches; the next
 * server always starts from `newRemoteServerSession`, never from
 * this session's state.
 */
export function teardownRemoteServerSession(
  session: RemoteServerSession,
  now: number,
): RemoteServerSession {
  return {
    ...session,
    status: 'disconnected',
    verifiedUsername: null,
    error: null,
    updatedAt: now,
  };
}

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

export function planRemoteServerLogin(
  entry: RemoteServerEntry,
  options: RemoteServerLoginOptions = {},
): RemoteServerLoginPlan | null {
  if (entry.transport !== 'ssh-forward') {
    // direct/tailscale: login happens on that server's own origin.
    return { kind: 'direct-origin', origin: entry.origin, sshArgv: null, interactive: false };
  }
  const target = buildSshLoginTarget(entry);
  if (!target || !entry.ssh) return null;
  const localPort = options.localForwardPort ?? 15173;
  const originUrl = new URL(entry.origin);
  const remote =
    options.remotePort ??
    (originUrl.port ? Number(originUrl.port) : originUrl.protocol === 'https:' ? 443 : 80);
  const validPort = (port: number) => Number.isInteger(port) && port >= 1 && port <= 65535;
  if (!validPort(localPort) || !validPort(remote)) return null;
  const argv = [
    'ssh',
    '-N',
    '-o',
    `StrictHostKeyChecking=${options.strictHostKeyChecking ?? 'ask'}`,
    '-o',
    'ExitOnForwardFailure=yes',
    '-p',
    String(entry.ssh.port),
  ];
  if (entry.authMethod === 'ssh-key') argv.push('-o', 'BatchMode=yes');
  if (entry.ssh.identityFile) argv.push('-i', entry.ssh.identityFile);
  if (entry.ssh.proxyJump) argv.push('-J', entry.ssh.proxyJump);
  argv.push('-L', `${localPort}:127.0.0.1:${remote}`, target);
  return {
    kind: 'ssh-forward',
    origin: `http://127.0.0.1:${localPort}`,
    sshArgv: argv,
    interactive: entry.authMethod === 'system-login',
  };
}
  const remotePort = options.remotePort ?? new URL(entry.origin).port;
  const remote = typeof remotePort === 'string' && remotePort ? Number(remotePort) : remotePort;
  if (!Number.isInteger(remote) || (remote as number) < 1 || (remote as number) > 65535) {
    return null;
