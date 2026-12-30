import type { HostInfo } from '@dockflow/client/lib/host-types';
import { sshArgs } from '../hosts/ssh-args';
import { sshSpawnEnv } from '../hosts/ssh-spawn-env';
import { buildTerminalEnv } from '../terminal-env';
import { remoteServerCommand } from './remote-server-command';

export function spawnLanguageServer(
  host: HostInfo,
  workspaceRoot: string,
  command: string[],
): ReturnType<typeof Bun.spawn> {
  if (host.kind === 'local') {
    return Bun.spawn(command, {
      cwd: workspaceRoot,
      env: buildTerminalEnv(),
      stdin: 'pipe',
      stdout: 'pipe',
      stderr: 'pipe',
    });
  }
  return Bun.spawn(
    [
      'ssh',
      ...sshArgs(host, ['-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=4']),
      remoteServerCommand(workspaceRoot, command),
    ],
    {
      ...(host.ownerId ? { env: sshSpawnEnv(host.ownerId) } : {}),
      stdin: 'pipe',
      stdout: 'pipe',
      stderr: 'pipe',
    },
  );
}
