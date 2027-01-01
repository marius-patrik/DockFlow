import type { SshRunner, TauriInvoke } from './ssh-runner';
import { isRunResult } from './ssh-runner-is-run-result';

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
