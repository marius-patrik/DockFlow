import type { SshBootstrapPlan } from './build-ssh-bootstrap-plan';

/**
 * SSH runner contract: the only component allowed to spawn system
 * OpenSSH for a registry server. The desktop (Tauri) shell implements
 * it with native commands (apps/native/src/ssh_runner.rs); the plain
 * web client has no runner and says so instead of faking a tunnel.
 *
 * Lifecycle: `probe` is a short `id -un` run proving the system
 * login and yielding the server-verified username. `startTunnel`
 * spawns the long-lived `ssh -N -L` forward and resolves only once
 * the local forward accepts connections (or rejects with the raw
 * run result for classification). `stopTunnel` kills that server's
 * forward; it is idempotent. One tunnel per server id — starting a
 * second tunnel for the same server replaces the first, while
 * different servers hold different local ports so a switch can prove
 * the new server before the old tunnel is torn down.
 *
 * No password or passphrase crosses this boundary in either
 * direction: stdin is closed, ssh-key auth is BatchMode, and a
 * system-login that would need a password prompt fails as
 * auth-denied for the needs-auth UX to explain.
 */
export interface SshRunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export interface SshTunnelHandle {
  serverId: string;
  /** Local forward port the tunnel listens on. */
  localForwardPort: number;
}

export interface SshRunner {
  probe(plan: SshBootstrapPlan): Promise<SshRunResult>;
  startTunnel(plan: SshBootstrapPlan): Promise<SshTunnelHandle>;
  stopTunnel(serverId: string): Promise<void>;
}

export type TauriInvoke = (command: string, args: Record<string, unknown>) => Promise<unknown>;
