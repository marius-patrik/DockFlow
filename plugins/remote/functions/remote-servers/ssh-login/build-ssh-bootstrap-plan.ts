import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { buildSshLoginTarget } from '../build-ssh-login-target';
import { DEFAULT_SSH_LOGIN_SETTINGS, type SshLoginSettings } from './ssh-login-settings';

/**
 * Client SSH bootstrap plan: the argv a Tauri/companion runner hands
 * to system OpenSSH to log in to one registry server (any server;
 * nothing here knows a specific host).
 *
 * - 'probe' runs the fixed remote command `id -un`, so the verified
 *   system username comes from the server, never client-asserted.
 * - 'tunnel' is `ssh -N -L` forwarding the server's loopback origin.
 * - ssh-key auth is BatchMode (agent/keychain only); system-login
 *   leaves the password prompt to OpenSSH itself. No password or
 *   passphrase is stored, sent, or accepted by this module.
 * - Argv is an array end to end, never a shell string, and every
 *   user-supplied element is re-validated here even though registry
 *   normalisation already checked it (defence in depth at the spawn
 *   boundary): a leading dash must never parse as an ssh option.
 */
export type SshBootstrapKind = 'probe' | 'tunnel';

export interface SshBootstrapPlan {
  serverId: string;
  kind: SshBootstrapKind;
  /** System OpenSSH argv; spawn without a shell. */
  argv: string[];
  /** Origin the client talks to once the plan succeeds. */
  origin: string;
  target: string;
  authMethod: RemoteServerEntry['authMethod'];
  /** True when OpenSSH itself will prompt (system-login password). */
  interactive: boolean;
  /** True when an unknown host key may raise a TOFU prompt. */
  hostKeyPromptPossible: boolean;
  localForwardPort: number | null;
  remotePort: number | null;
  settings: SshLoginSettings;
}

export type SshBootstrapPlanResult =
  { ok: true; plan: SshBootstrapPlan } | { ok: false; errors: string[] };

// Destination-ish values: no leading dash, no whitespace/control/shell chars.
const SAFE_TARGET = /^[A-Za-z0-9._@:][A-Za-z0-9._@:-]*$/;
// ProxyJump additionally allows comma-separated hops.
const SAFE_PROXY_JUMP = /^[A-Za-z0-9._@:][A-Za-z0-9._@:,-]*$/;
// Identity paths may contain spaces/slashes (one argv element), never
// control characters and never a leading dash.
function safeIdentityFile(value: string): boolean {
  if (!value || value.length > 512 || value.startsWith('-')) return false;
  return [...value].every((ch) => {
    const code = ch.codePointAt(0) ?? 0;
    return code > 0x1f && code !== 0x7f;
  });
}

function validPort(port: number): boolean {
  return Number.isInteger(port) && port >= 1 && port <= 65535;
}

function validate(
  entry: RemoteServerEntry,
  ssh: NonNullable<RemoteServerEntry['ssh']>,
  settings: SshLoginSettings,
): string[] {
  const checks: [boolean, string][] = [
    [!ssh.alias || SAFE_TARGET.test(ssh.alias), 'unsafe-alias'],
    [Boolean(ssh.alias) || SAFE_TARGET.test(ssh.hostname), 'unsafe-hostname'],
    [!ssh.username || SAFE_TARGET.test(ssh.username), 'unsafe-username'],
    [!ssh.proxyJump || SAFE_PROXY_JUMP.test(ssh.proxyJump), 'unsafe-proxy-jump'],
    [!ssh.identityFile || safeIdentityFile(ssh.identityFile), 'unsafe-identity-file'],
    [validPort(ssh.port), 'invalid-ssh-port'],
    [validPort(settings.localForwardPort), 'invalid-local-forward-port'],
    [settings.remotePort === null || validPort(settings.remotePort), 'invalid-remote-port'],
    [
      Number.isInteger(settings.connectTimeoutSec) &&
        settings.connectTimeoutSec >= 1 &&
        settings.connectTimeoutSec <= 120,
      'invalid-connect-timeout',
    ],
    [Boolean(buildSshLoginTarget(entry)), 'missing-ssh-target'],
  ];
  return checks.filter(([ok]) => !ok).map(([, code]) => code);
}

function resolveRemotePort(
  entry: RemoteServerEntry,
  settings: SshLoginSettings,
  errors: string[],
): number | null {
  if (settings.remotePort !== null) return settings.remotePort;
  try {
    const url = new URL(entry.origin);
    const port = url.port ? Number(url.port) : url.protocol === 'https:' ? 443 : 80;
    if (!validPort(port)) errors.push('invalid-remote-port');
    return port;
  } catch {
    errors.push('invalid-origin');
    return null;
  }
}

export function buildSshBootstrapPlan(
  entry: RemoteServerEntry,
  kind: SshBootstrapKind,
  settings: SshLoginSettings = DEFAULT_SSH_LOGIN_SETTINGS,
): SshBootstrapPlanResult {
  const ssh = entry.ssh;
  if (!ssh) return { ok: false, errors: ['missing-ssh-target'] };
  const errors = validate(entry, ssh, settings);
  const target = buildSshLoginTarget(entry);
  const remotePort = kind === 'tunnel' ? resolveRemotePort(entry, settings, errors) : null;
  if (errors.length > 0 || !target) return { ok: false, errors: [...new Set(errors)] };

  const argv = [
    'ssh',
    '-o',
    `StrictHostKeyChecking=${settings.strictHostKeyChecking}`,
    '-o',
    `ConnectTimeout=${settings.connectTimeoutSec}`,
    '-o',
    `ServerAliveInterval=${settings.serverAliveIntervalSec}`,
    '-o',
    `ServerAliveCountMax=${settings.serverAliveCountMax}`,
    '-o',
    `ForwardAgent=${settings.forwardAgent ? 'yes' : 'no'}`,
    '-o',
    entry.authMethod === 'ssh-key'
      ? 'PreferredAuthentications=publickey'
      : 'PreferredAuthentications=keyboard-interactive,password,publickey',
  ];
  if (entry.authMethod === 'ssh-key') argv.push('-o', 'BatchMode=yes');
  if (settings.identitiesOnly) argv.push('-o', 'IdentitiesOnly=yes');
  if (kind === 'tunnel') argv.push('-o', 'ExitOnForwardFailure=yes', '-N');
  else argv.push('-T');
  argv.push('-p', String(ssh.port));
  if (ssh.identityFile) argv.push('-i', ssh.identityFile);
  if (ssh.proxyJump) argv.push('-J', ssh.proxyJump);
  if (kind === 'tunnel') {
    argv.push('-L', `${settings.localForwardPort}:127.0.0.1:${remotePort}`);
  }
  argv.push(target);
  // Fixed remote command, never user input: asks the system who we are.
  if (kind === 'probe') argv.push('id', '-un');

  return {
    ok: true,
    plan: {
      serverId: entry.id,
      kind,
      argv,
      origin: kind === 'tunnel' ? `http://127.0.0.1:${settings.localForwardPort}` : entry.origin,
      target,
      authMethod: entry.authMethod,
      interactive: entry.authMethod === 'system-login',
      hostKeyPromptPossible: settings.strictHostKeyChecking === 'ask',
      localForwardPort: kind === 'tunnel' ? settings.localForwardPort : null,
      remotePort,
      settings: { ...settings },
    },
  };
}
