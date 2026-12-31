import { detectShellKind } from '@dockflow/lib/detect-shell-kind';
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
  /**
   * Sign a server-issued login challenge locally with the user's
   * key (native `ssh_sign_challenge`: system `ssh-keygen -Y sign
   * -n dockflow-login`). Resolves with the armoured signature only —
   * the private key, passphrase and agent secret never cross this
   * boundary and never travel to the server. `identityFile` is the
   * entry's configured identity path, or null for the native
   * default (`~/.ssh/id_ed25519`, its `.pub` half for
   * agent/keychain-held keys).
   */
  signChallenge(challenge: string, identityFile: string | null): Promise<string>;
}

/**
 * Per-server local forward port derived from the adjustable base
 * port: stable for one server, distinct across servers (hash spread
 * over 1000 ports), so two servers' tunnels can coexist during a
 * switch and a failed switch leaves the old tunnel untouched.
 */
export function deriveLocalForwardPort(serverId: string, basePort: number): number {
  let hash = 0;
  for (const ch of serverId) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  const port = basePort + (hash % 1000);
  return port <= 65535 ? port : basePort;
}

/**
 * Argv for the one retry after TOFU trust was decided in
 * decide-host-key-trust (user confirmed the exact fingerprint, or it
 * matches the persisted one): OpenSSH may now record the key
 * (accept-new). Callers must never apply this to an unconfirmed or
 * mismatched fingerprint. Everything else in the argv is untouched.
 */
export function argvWithTrustedHostKey(argv: string[]): string[] {
  return argv.map((arg) =>
    arg.startsWith('StrictHostKeyChecking=') ? 'StrictHostKeyChecking=accept-new' : arg,
  );
}

export type TauriInvoke = (command: string, args: Record<string, unknown>) => Promise<unknown>;

function isRunResult(value: unknown): value is SshRunResult {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.exitCode === 'number' &&
    typeof record.stdout === 'string' &&
    typeof record.stderr === 'string'
  );
}

/** Runner over Tauri commands; invoke is injectable for tests. */
export function createTauriSshRunner(invoke: TauriInvoke): SshRunner {
  return {
    async probe(plan) {
      const result = await invoke('ssh_probe', { argv: plan.argv });
      if (!isRunResult(result)) throw new Error('SSH probe returned an invalid result');
      return result;
    },
    async startTunnel(plan) {
      if (plan.localForwardPort === null) throw new Error('Tunnel plan has no local forward');
      const result = await invoke('ssh_tunnel_start', {
        serverId: plan.serverId,
        argv: plan.argv,
        localForwardPort: plan.localForwardPort,
      });
      // The native side resolves with the run result when ssh exits
      // before the forward is ready; surface it for classification.
      if (isRunResult(result)) {
        throw Object.assign(new Error('SSH tunnel failed to start'), { runResult: result });
      }
      return { serverId: plan.serverId, localForwardPort: plan.localForwardPort };
    },
    async stopTunnel(serverId) {
      await invoke('ssh_tunnel_stop', { serverId });
    },
    async signChallenge(challenge, identityFile) {
      const result = await invoke('ssh_sign_challenge', { challenge, identityFile });
      const signature =
        typeof result === 'string'
          ? result
          : result && typeof result === 'object'
            ? (result as Record<string, unknown>).signature
            : null;
      if (
        typeof signature !== 'string' ||
        !signature.includes('-----BEGIN SSH SIGNATURE-----') ||
        !signature.includes('-----END SSH SIGNATURE-----')
      ) {
        throw new Error('Local SSH signing returned no signature');
      }
      return signature;
    },
  };
}

/** Extract the classified run result from a startTunnel rejection. */
export function tunnelFailureResult(caught: unknown): SshRunResult {
  const runResult = (caught as { runResult?: unknown } | null)?.runResult;
  if (isRunResult(runResult)) return runResult;
  return {
    exitCode: 1,
    stdout: '',
    stderr: caught instanceof Error ? caught.message : 'SSH tunnel failed',
  };
}

/**
 * The runner for this client, or null in the plain web client.
 * Tauri detection is the presence of its internals bridge; the API
 * package is imported lazily so web bundles never pay for it.
 */
export async function defaultSshRunner(): Promise<SshRunner | null> {
  if (detectShellKind() !== 'native') return null;
  const { invoke } = await import('@tauri-apps/api/core');
  return createTauriSshRunner((command, args) => invoke(command, args));
}
