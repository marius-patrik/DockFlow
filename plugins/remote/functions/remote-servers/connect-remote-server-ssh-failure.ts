import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import type { ConnectRemoteServerDeps, RemoteSessionState } from './connect-remote-server';
import { failure } from './connect-remote-server-failure';
import { setState } from './connect-remote-server-set-state';
import { remoteSessionState } from './remote-session-state';
import { classifySshLoginResult } from './ssh-login/classify-ssh-login-result';
import { decideHostKeyTrust } from './ssh-login/decide-host-key-trust';
import { knownHostKeyFingerprint } from './ssh-login/known-host-key-fingerprint';
import type { SshLoginSettings } from './ssh-login/ssh-login-settings';
import { trustKnownHostKey } from './ssh-login/trust-known-host-key';

export function sshFailure(
  entry: RemoteServerEntry,
  deps: ConnectRemoteServerDeps,
  run: { exitCode: number; stdout: string; stderr: string },
  settings: SshLoginSettings,
  userConfirmedFingerprint: string | undefined,
  target: string,
): { retryWithTrustedArgv: true; fingerprint: string } | RemoteSessionState {
  const result = classifySshLoginResult(run);
  if (result.status === 'ok') return failure(entry, 'unknown', 'SSH login failed', false);
  if (result.kind === 'host-key-unknown' && result.fingerprint) {
    const trust = decideHostKeyTrust({
      policy: settings.strictHostKeyChecking,
      knownFingerprint: deps.knownHostKeyFingerprint?.(entry) ?? knownHostKeyFingerprint(entry.id),
      presentedFingerprint: result.fingerprint,
      userConfirmed: userConfirmedFingerprint === result.fingerprint,
    });
    if (trust.decision === 'prompt') {
      remoteSessionState.pendingHostKey = { entry, deps, fingerprint: result.fingerprint };
      return setState({
        status: 'host-key-prompt',
        serverId: entry.id,
        name: entry.name,
        fingerprint: result.fingerprint,
      });
    }
    if (trust.decision === 'reject-mismatch') {
      return failure(entry, 'host-key-mismatch', trust.reason, false);
    }
    if (trust.decision !== 'trust-new' && trust.decision !== 'trust-known') {
      return failure(entry, 'host-key-rejected', trust.reason, false);
    }
    // Trusted: persist before the accept-new retry, so the decision
    // survives even if auth then fails.
    if (deps.trustHostKey) deps.trustHostKey(entry, result.fingerprint, target);
    else trustKnownHostKey({ serverId: entry.id, fingerprint: result.fingerprint, target });
    return { retryWithTrustedArgv: true, fingerprint: result.fingerprint };
  }
  if (result.kind === 'host-key-mismatch') {
    return failure(
      entry,
      'host-key-mismatch',
      'Host key changed; remove the old key out of band before trusting a new one',
      false,
    );
  }
  if (result.kind === 'auth-denied') {
    return failure(
      entry,
      'auth-denied',
      'SSH authentication denied — check the SSH key/agent for this server; Dockflow never asks for a password',
      false,
    );
  }
  return failure(entry, 'unreachable', `SSH login failed (${result.kind})`, result.retryable);
}
