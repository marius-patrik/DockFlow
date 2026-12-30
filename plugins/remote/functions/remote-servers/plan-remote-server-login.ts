import type { RemoteServerEntry } from '@dockflow/lib/remote-servers/remote-server-types';
import { buildSshLoginTarget } from './build-ssh-login-target';
import type { RemoteServerLoginOptions, RemoteServerLoginPlan } from './remote-server-session';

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
